import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';

const rootDir = fileURLToPath(new URL('..', import.meta.url));
const html = fs.readFileSync(path.join(rootDir, 'index.html'), 'utf8');
const scripts = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)];
assert.ok(scripts.length >= 1, 'index.html must contain inline script');

function loadApp(extraDoc) {
  const timers = new Map();
  let nextId = 1;
  const fakeWindow = { matchMedia: () => ({ matches: false }) };
  const fakeDoc = extraDoc || {
    addEventListener: () => {},
    getElementById: () => null,
    querySelector: () => null,
    querySelectorAll: () => [],
    body: { dataset: {} }
  };

  const sandbox = {
    window: fakeWindow,
    document: fakeDoc,
    setInterval: (fn, ms) => { const id = nextId++; timers.set(id, { fn, ms }); return id; },
    clearInterval: (id) => { timers.delete(id); },
    setTimeout: (fn) => { const id = nextId++; timers.set(id, { fn, ms: 9999 }); return id; },
    clearTimeout: (id) => { timers.delete(id); },
    requestAnimationFrame: () => 0,
    performance: { now: () => 0 },
    console, Date, Math, Object, Array, String, Number, Boolean, Set, Map,
    URL: { createObjectURL: () => 'blob:mock', revokeObjectURL: () => {} }
  };

  vm.runInNewContext(scripts[0][1], sandbox);
  assert.ok(fakeWindow.__SKILLBOX_AXON__, '__SKILLBOX_AXON__ hook must exist');
  return {
    api: fakeWindow.__SKILLBOX_AXON__,
    tickFlashTimers: (n = 8) => {
      for (let i = 0; i < n; i++) {
        for (const [id, t] of [...timers.entries()]) {
          if (timers.has(id) && t.ms <= 300) t.fn();
        }
      }
    },
    flashTimerCount: () => [...timers.values()].filter((t) => t.ms <= 300).length
  };
}

// 1. Static regression guards: zero legacy scenarioId / q1-q4 / 14.2 MB / CAM-01 leaks
{
  const runtimeJs = scripts[0][1];
  assert.equal(/\bscenarioId\b/.test(runtimeJs), false, 'runtime JS must not contain legacy scenarioId');
  assert.equal(/params\.q[1-4]\b/.test(runtimeJs), false, 'runtime JS must not reference legacy q1-q4 keys');
  assert.equal(/14\.2\s*MB/.test(html), false, 'sync screen must not hardcode unverified 14.2 MB');
  assert.equal(/CAM-01/.test(html), false, 'live screen must not use third-person CAM-01 badge');
  assert.equal(/<body[^>]*\bdata-tab=/.test(html), false, '<body> must use data-active-screen');
  assert.equal(/\.opt-btn:hover:not\(:disabled\)\s*\{/.test(html), false, '.opt-btn:hover must exclude :not(.is-active)');
  assert.equal(/\.screen-home,\s*\.screen-config\s*\{\s*display:/m.test(html), false, 'responsive media queries must scope display overrides to .is-active');
}

// 2. Full 4 robots x 6 Skills = 24-cell heterogeneous capability matrix assertion
{
  const { api } = loadApp();
  const expected = {
    'unit-01': {
      coffee_serve: 'available',
      water_supply: 'constrained',
      pantry_tidy: 'unsupported',
      meeting_setup: 'unsupported',
      wayfinding: 'constrained',
      showroom_tour: 'unsupported'
    },
    'unit-02': {
      coffee_serve: 'unsupported',
      water_supply: 'available',
      pantry_tidy: 'available',
      meeting_setup: 'unsupported',
      wayfinding: 'unsupported',
      showroom_tour: 'unsupported'
    },
    'unit-03': {
      coffee_serve: 'unsupported',
      water_supply: 'constrained',
      pantry_tidy: 'unsupported',
      meeting_setup: 'available',
      wayfinding: 'unsupported',
      showroom_tour: 'unsupported'
    },
    'unit-04': {
      coffee_serve: 'unsupported',
      water_supply: 'unsupported',
      pantry_tidy: 'unsupported',
      meeting_setup: 'unsupported',
      wayfinding: 'available',
      showroom_tour: 'available'
    }
  };

  let cellCount = 0;
  for (const [rid, expMap] of Object.entries(expected)) {
    const robot = api.getRobot(rid);
    assert.ok(robot, `robot ${rid} must exist`);
    let openForRobot = 0;
    for (const sid of api.SKILL_ORDER) {
      cellCount += 1;
      const sk = api.getSkill(sid);
      const res = api.assessSkill(robot, sk, api.skillDefaultsForRobot(sk, robot));
      assert.equal(res.tier, expMap[sid], `matrix mismatch for ${rid} x ${sid}: got ${res.tier}, expected ${expMap[sid]}`);
      if (res.tier === 'available' || res.tier === 'constrained') openForRobot += 1;
      if (res.tier === 'unsupported') {
        assert.equal(res.canSubmit, false);
        assert.ok(res.blockers.length >= 1);
        assert.ok(res.recommendations.length >= 1, `${rid} x ${sid} must recommend at least one capable robot`);
      }
    }
    assert.ok(openForRobot >= 2, `${rid} must have at least 2 executable Skills`);
  }
  assert.equal(cellCount, 24, 'must verify all 24 Robot x Skill cells');

  // Unknown lookups return null (never silently fall back to unit-01 or coffee_serve)
  assert.equal(api.getRobot('unit-999'), null);
  assert.equal(api.getSkill('nonexistent_skill'), null);
}

// 3. Dynamic Skill form switching, conditional fields, option-level body constraint & cross-robot rec
{
  const { api } = loadApp();

  // UNIT 02: pantry_tidy with includeWater='no' must NOT include waterPack in frozen snapshot
  api.selectRobot('unit-02');
  api.setSkillForRobot('unit-02', 'pantry_tidy', false);
  api.setParam('unit-02', 'includeWater', 'yes');
  api.setParam('unit-02', 'waterPack', 'barrel');
  api.setParam('unit-02', 'includeWater', 'no');
  assert.equal(api.confirmAndTrain('unit-02'), true);
  assert.equal(api.getTask('unit-02').params.waterPack, undefined, 'disabled conditional waterPack must be stripped from frozen snapshot');

  // Once preparing, direct param mutation is rejected until explicitly withdrawn
  assert.equal(api.setParam('unit-02', 'tidyScope', 'full_desk'), false);
  assert.equal(api.withdrawToEdit('unit-02'), true);
  assert.equal(api.getTask('unit-02'), null);

  // Switch UNIT 02 to water_supply -> barrel is allowed!
  api.setSkillForRobot('unit-02', 'water_supply', false);
  assert.equal(api.setParam('unit-02', 'waterPack', 'barrel'), true);
  assert.equal(api.ensureDraft('unit-02').params.waterPack, 'barrel');

  // UNIT 03 on water_supply: bottle allowed, barrel hard-rejected (even via direct state function!)
  api.selectRobot('unit-03');
  api.setSkillForRobot('unit-03', 'water_supply', false);
  assert.equal(api.setParam('unit-03', 'waterPack', 'barrel'), false, 'UNIT 03 must reject barrel water directly');
  const u3BarrelCheck = api.assessSkill(api.getRobot('unit-03'), api.getSkill('water_supply'), { waterPack: 'barrel', destination: 'pantry' });
  assert.equal(u3BarrelCheck.canSubmit, false);
  assert.ok(u3BarrelCheck.recommendations.some((rec) => rec.robot.id === 'unit-02'), 'must recommend UNIT 02 for barrel water to pantry');

  // Stale revision click must be rejected
  const rev = api.ensureDraft('unit-03').revision;
  assert.equal(api.setParam('unit-03', 'waterPack', 'bottle', 'water_supply', rev - 1), false, 'stale revision must be ignored');
}

// 4. Strict snapshot lifecycle, zero-flicker 0->100 flashing, dual-focus & explicit completion/missed-window
{
  const { api, tickFlashTimers, flashTimerCount } = loadApp();

  // UNIT 01 coffee_serve end-to-end
  api.selectRobot('unit-01');
  api.submitCommand();
  assert.equal(api.state.activeTab, 'config');
  assert.equal(api.confirmAndTrain('unit-01'), true);
  assert.equal(api.state.activeTab, 'sync');
  assert.equal(api.getTask('unit-01').status, 'preparing');

  // Double confirm must not create a second task
  assert.equal(api.confirmAndTrain('unit-01'), false);

  // +3H starts flashing monotonically from 0 -> 100
  api.advance3Hours(false);
  assert.equal(api.getTask('unit-01').status, 'flashing');
  assert.equal(api.getTask('unit-01').flashProgress, 0);
  tickFlashTimers(1);
  const midPct = api.getTask('unit-01').flashProgress;
  assert.ok(midPct > 0 && midPct < 100, `expected intermediate flash progress, got ${midPct}`);
  tickFlashTimers(6);
  assert.equal(api.getTask('unit-01').status, 'ready');
  assert.equal(api.getTask('unit-01').flashProgress, 100);
  assert.equal(flashTimerCount(), 0);

  // Jump to 09:00 -> UNIT 01 enters executing AND UNIT 02-04 routine schedules are executing too!
  api.jumpToWindow();
  assert.equal(api.getTask('unit-01').status, 'executing');
  assert.equal(api.state.activeTab, 'live');
  assert.equal(api.state.monitorRobotId, 'unit-01');
  assert.equal(api.getLiveOperation('unit-02').status, 'executing');
  assert.equal(api.getLiveOperation('unit-03').status, 'executing');
  assert.equal(api.getLiveOperation('unit-04').status, 'executing');

  // Dual focus: switching monitorRobotId to unit-02 MUST NOT change selectedRobotId (unit-01)
  api.selectMonitorRobot('unit-02');
  assert.equal(api.state.monitorRobotId, 'unit-02');
  assert.equal(api.state.selectedRobotId, 'unit-01');
  assert.equal(api.markDone('unit-02'), false, 'routine schedule cannot be completed via user markDone');
  assert.equal(api.getTask('unit-01').status, 'executing');

  // Explicit completion event marks UNIT 01 completed
  api.selectMonitorRobot('unit-01');
  assert.equal(api.markDone('unit-01'), true);
  assert.equal(api.getTask('unit-01').status, 'completed');

  // Strict missed-window rule: jumping past an unstarted ready window marks missedWindow, NEVER auto-completed!
  api.resetAll();
  api.selectRobot('unit-01');
  api.confirmAndTrain('unit-01');
  api.advance3Hours(true);
  assert.equal(api.getTask('unit-01').status, 'ready');
  api.state.simNowMs = api.getTask('unit-01').serviceEndMs + 60 * 1000;
  api.advance3Hours(false);
  assert.equal(api.getTask('unit-01').status, 'ready');
  assert.equal(api.getTask('unit-01').missedWindow, true, 'unstarted passed window must be missedWindow, never completed');
}

// 5. Auto-walkthrough session isolation: mid-flashing task resumes from exact paused percentage!
{
  const { api, tickFlashTimers } = loadApp();
  api.selectRobot('unit-01');
  api.confirmAndTrain('unit-01');
  api.advance3Hours(false);
  tickFlashTimers(1); // 25%
  const pausedPct = api.getTask('unit-01').flashProgress;
  assert.equal(pausedPct, 25);

  api.toggleAutoWalkthrough();
  assert.equal(api.state.showcaseAutoRunning, true);
  api.toggleAutoWalkthrough(); // stop & restore
  assert.equal(api.state.showcaseAutoRunning, false);
  assert.equal(api.getTask('unit-01').status, 'flashing');
  assert.equal(api.getTask('unit-01').flashProgress, 25, 'restored task must resume from exact 25%, never jump to 100%');
}

// 6. Nameplate recognition & unique Box / Robot binding
{
  const { api } = loadApp();
  assert.equal(api.state.robots.length, 4);

  // Duplicate boxId with spaces/lowercase must be rejected!
  const dupBox = api.attachNewBox('茶水间', ' box-a01 ', 'SN-SRV-05');
  assert.equal(dupBox.ok, false);
  assert.equal(api.state.robots.length, 4);

  // Pre-registered nameplate SN-SRV-05 creates verified instance of model-serve-pro (NOT a 5th model)
  const addKnown = api.attachNewBox('二楼洽谈室', 'BOX-A05', 'sn-srv-05');
  assert.equal(addKnown.ok, true);
  assert.equal(api.state.robots.length, 5);
  assert.equal(addKnown.robot.modelId, 'model-serve-pro');
  assert.equal(addKnown.robot.recognitionStatus, 'verified');

  // Idempotent duplicate submit returns existing without adding unit-06
  const idem = api.attachNewBox('二楼洽谈室', 'BOX-A05', 'SN-SRV-05');
  assert.equal(idem.ok, true);
  assert.equal(api.state.robots.length, 5);

  // Unknown nameplate creates unverified robot with ZERO open Skills (even if place is '茶水间')
  const addUnknown = api.attachNewBox('茶水间', 'BOX-A06', 'SN-UNK-99');
  assert.equal(addUnknown.ok, true);
  assert.equal(addUnknown.robot.recognitionStatus, 'unverified');
  assert.equal(addUnknown.robot.modelId, null);
  const unkCheck = api.assessSkill(addUnknown.robot, api.getSkill('pantry_tidy'), {});
  assert.equal(unkCheck.tier, 'unverified');
  assert.equal(unkCheck.canSubmit, false);

  // Newly added robot must NOT borrow UNIT 01 POV video!
  const pov5 = api.resolvePovFeed('unit-05');
  assert.equal(pov5.mode, 'empty');
}

// 7. Strict POV truth & anti-mismatch guards + full 21 stage images, 4 avatars, 10 POV files, 1 floorplan manifest check
{
  const { api } = loadApp();

  // UNIT 02 doing water_supply (barrel) MUST NOT show mug-stacking POV snapshot!
  api.selectRobot('unit-02');
  api.setSkillForRobot('unit-02', 'water_supply', false);
  api.setParam('unit-02', 'waterPack', 'barrel');
  api.confirmAndTrain('unit-02');
  api.advance3Hours(true);
  const u2WaterPov = api.resolvePovFeed('unit-02');
  assert.equal(u2WaterPov.mode, 'empty', 'UNIT 02 barrel water must not borrow mug-stacking POV');

  // UNIT 04 wayfinding shows its own snapshot (never UNIT 01 coffee video!)
  const u4Pov = api.resolvePovFeed('unit-04');
  assert.equal(u4Pov.mode, 'snapshot');
  assert.equal(u4Pov.src, 'assets/pov/pov_u04_showroom.webp');

  // UNIT 01 glass iced coffee explicitly flags configMismatch
  api.resetAll();
  api.selectRobot('unit-01');
  api.setParam('unit-01', 'cupType', 'glass');
  api.setParam('unit-01', 'temperature', 'iced');
  api.confirmAndTrain('unit-01');
  api.advance3Hours(true);
  api.jumpToWindow();
  const u1IcedPov = api.resolvePovFeed('unit-01');
  assert.equal(u1IcedPov.mode, 'video');
  assert.equal(u1IcedPov.configMismatch, true);
  assert.ok(u1IcedPov.camLabel.includes('配置不同'));

  // Verify ALL 21 stage images + 4 avatars exist and stay <= 900 KiB total
  const stageFiles = new Set();
  let stageBytes = 0;
  for (const m of Object.values(api.BODY_MODELS)) {
    for (const rel of [m.media.avatar, m.media.idle, ...Object.values(m.media.props)]) {
      const full = path.join(rootDir, rel);
      assert.ok(fs.existsSync(full), `missing stage asset: ${rel}`);
      if (!stageFiles.has(rel)) {
        stageFiles.add(rel);
        stageBytes += fs.statSync(full).size;
      }
    }
  }
  assert.equal(stageFiles.size, 25, `expected 21 stage images + 4 avatars = 25 files, got ${stageFiles.size}`);
  assert.ok(stageBytes <= 900 * 1024, `stage assets ${stageBytes} bytes exceed 900 KiB budget`);

  // Verify ALL 3 new stage assets are reachable via resolveStageView!
  api.resetAll();
  api.setSkillForRobot('unit-01', 'water_supply', false);
  assert.equal(api.resolveStageView('unit-01').src, 'assets/stage/u01_05_bottle_water.webp');
  api.setSkillForRobot('unit-01', 'wayfinding', false);
  assert.equal(api.resolveStageView('unit-01').src, 'assets/stage/u01_06_wayfinding.webp');
  api.selectRobot('unit-03');
  api.setSkillForRobot('unit-03', 'water_supply', false);
  assert.equal(api.resolveStageView('unit-03').src, 'assets/stage/u03_04_bottle_water.webp');

  // Verify ALL 10 POV files + 1 floorplan exist on disk & stay within size budget
  const povFiles = [
    ...api.POV_STAGES_COFFEE.flatMap((s) => [s.mp4, s.poster, ...(s.endPoster ? [s.endPoster] : [])]),
    ...Object.values(api.POV_SNAPSHOTS).map((s) => s.src)
  ];
  const uniquePov = [...new Set(povFiles)];
  assert.equal(uniquePov.length, 10, `expected exactly 10 POV files, got ${uniquePov.length}`);
  let povBytes = 0;
  uniquePov.forEach((rel) => {
    const full = path.join(rootDir, rel);
    assert.ok(fs.existsSync(full), `missing POV asset: ${rel}`);
    povBytes += fs.statSync(full).size;
  });
  assert.ok(povBytes <= 3.6 * 1024 * 1024, `POV assets ${povBytes} exceed 3.6 MiB budget`);

  const floorFull = path.join(rootDir, api.FLOORPLAN_IMG);
  assert.ok(fs.existsSync(floorFull), 'missing venue floorplan');
  assert.ok(fs.statSync(floorFull).size <= 250 * 1024, 'floorplan should stay <= 250 KiB');
}

// 8. Negation & digit-boundary parsing guards + explicit invalid time window rejection
{
  const { api } = loadApp();
  const p1 = api.parseSkillParams('明天 9 点来一杯不要拉花的陶瓷杯咖啡', 'coffee_serve');
  assert.equal(p1.matchedParams.latteArt, 'plain');
  assert.equal(p1.matchedParams.cupType, 'ceramic');

  const p2 = api.parseSkillParams('明天送 16 份会议资料', 'meeting_setup');
  assert.equal(p2.matchedParams.docCount, undefined, '16 份 must not falsely match 6 份');
  assert.equal(p2.outOfRange.length, 1);

  const wBad = api.parseWindowDetailed('明天 15:00-14:00 给门口客人端咖啡', api.getSkill('coffee_serve'));
  assert.equal(wBad.invalid, true, 'end before start must be flagged invalid');
}

console.log('ALL 8 V4.0.0 GUARD TEST SUITES PASSED (24-CELL MATRIX + DYNAMIC SKILLS + POV + FLOORPLAN + SNAPSHOTS)');
