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

// 1. Full 5-step end-to-end flow: home -> config -> sync -> live -> completed
{
  const { api, tickFlashTimers } = loadApp();
  assert.equal(api.state.activeTab, 'home');
  api.selectRobot('unit-01');
  api.submitCommand();
  assert.equal(api.state.activeTab, 'config');

  api.setParam('unit-01', 'q1', '外带纸杯');
  api.confirmAndTrain('unit-01');
  assert.equal(api.state.activeTab, 'sync');
  assert.equal(api.getTask('unit-01').status, 'preparing');

  // Switch to unit-02 and back -> retains state
  api.selectRobot('unit-02', 'home');
  assert.equal(api.getTask('unit-02'), null);
  api.selectRobot('unit-01', 'sync');
  assert.equal(api.getTask('unit-01').params.q1, '外带纸杯');

  api.advance3Hours(false);
  tickFlashTimers(8);
  assert.equal(api.getTask('unit-01').status, 'ready');
  assert.equal(api.getTask('unit-01').flashProgress, 100);

  api.jumpToWindow();
  assert.equal(api.getTask('unit-01').status, 'executing');
  assert.equal(api.state.activeTab, 'live');
  assert.equal(api.state.activeChapterId, 'ch-02');

  api.markDone('unit-01');
  assert.equal(api.getTask('unit-01').status, 'completed');
  assert.equal(api.state.activeChapterId, 'ch-04');
  assert.equal(api.fmtClock(api.getTask('unit-01').completedAtMs), '12.05 09:00');
}

// 2. Strict gate: unconfirmed or un-flashed tasks never execute
{
  const { api } = loadApp();
  api.selectRobot('unit-01');
  api.submitCommand();
  api.jumpToWindow();
  assert.equal(api.getTask('unit-01').status, 'clarifying');
  assert.notEqual(api.state.activeTab, 'live');
}

// 3. Reopening a ready task forces re-confirmation & re-flash while preserving params
{
  const { api } = loadApp();
  api.selectRobot('unit-01');
  api.submitCommand();
  api.setParam('unit-01', 'q1', '外带纸杯');
  api.confirmAndTrain('unit-01');
  api.advance3Hours(true);
  assert.equal(api.getTask('unit-01').status, 'ready');
  api.reopenForReedit('unit-01');
  assert.equal(api.getTask('unit-01').status, 'clarifying');
  assert.equal(api.getTask('unit-01').flashProgress, 0);
  assert.equal(api.getTask('unit-01').params.q1, '外带纸杯');
  assert.equal(api.state.activeTab, 'config');
  assert.equal(api.resolveStageView('unit-01').phase, '待确认');
}

// 4. Multi-robot concurrent flashing completes independently & clears timers
{
  const { api, tickFlashTimers, flashTimerCount } = loadApp();
  api.selectRobot('unit-01'); api.submitCommand(); api.confirmAndTrain('unit-01');
  api.selectRobot('unit-03'); api.submitCommand(); api.confirmAndTrain('unit-03');
  api.advance3Hours(false);
  assert.equal(flashTimerCount(), 2);
  tickFlashTimers(8);
  assert.equal(api.getTask('unit-01').status, 'ready');
  assert.equal(api.getTask('unit-03').status, 'ready');
  assert.equal(flashTimerCount(), 0);
}

// 5. Devices module: attaching a new dorsal SkillBox adds unit-05 with fallback avatar (never unit-01's avatar)
{
  const { api } = loadApp();
  assert.equal(api.state.robots.length, 4);
  api.attachNewBox('二楼洽谈室', 'BOX-A05');
  assert.equal(api.state.robots.length, 5);
  assert.equal(api.state.selectedRobotId, 'unit-05');
  assert.equal(api.getRobot('unit-05').boxId, 'BOX-A05');
  assert.equal(api.state.activeTab, 'home');
  assert.equal(api.getRobotAvatar('unit-05'), 'assets/robot-bust.jpg');
  assert.notEqual(api.getRobotAvatar('unit-05'), api.getRobotAvatar('unit-01'));
  const v5 = api.resolveStageView('unit-05');
  assert.equal(v5.src, 'assets/robot-bust.jpg');
  assert.equal(v5.phase, '待命');
}

// 6. Custom time window parsing & 3h feasibility check
{
  const { api } = loadApp();
  api.state.drafts['unit-01'] = '明天 8:00 到 8:30 给客人端咖啡';
  api.submitCommand();
  api.confirmAndTrain('unit-01');
  assert.equal(api.fmtClock(api.getTask('unit-01').serviceStartMs), '12.05 08:00');
  api.advance3Hours(true);
  api.jumpToWindow();
  assert.equal(api.getTask('unit-01').status, 'executing');
}

// 7. Regression guards: body data-tab, hover specificity & responsive inactive screen display
{
  assert.equal(/<body[^>]*\bdata-tab=/.test(html), false, '<body> must use data-active-screen, never data-tab');
  assert.equal(/closest\(['"]\[data-tab\]['"]\)/.test(html), false, 'use button[data-tab] in click delegation');
  assert.equal(/\.opt-btn:hover:not\(:disabled\)\s*\{/.test(html), false, '.opt-btn:hover must exclude :not(.is-active)');
  assert.equal(/\.screen-home,\s*\.screen-config\s*\{\s*display:/m.test(html), false, 'responsive media queries must scope display overrides to .screen-home.is-active, .screen-config.is-active so inactive screens stay display:none');
}

// 8. Asset manifest, size budget (<= 700 KiB), 84 full combinations & 18-image reachability
{
  const { api } = loadApp();
  const stageFiles = new Set();
  let totalBytes = 0;

  for (const [rid, m] of Object.entries(api.ROBOT_MEDIA)) {
    for (const rel of [m.avatar, m.idle, ...Object.values(m.props)]) {
      const full = path.join(rootDir, rel);
      assert.ok(fs.existsSync(full), `missing stage asset for ${rid}: ${rel}`);
      if (!stageFiles.has(rel)) {
        stageFiles.add(rel);
        totalBytes += fs.statSync(full).size;
      }
    }
  }
  assert.equal(stageFiles.size, 22, 'must ship exactly 18 stage images + 4 dedicated avatars');
  assert.ok(totalBytes <= 700 * 1024, `stage assets total ${totalBytes} bytes exceeds 700 KiB budget`);

  // Enumerate all 84 full parameter combinations across the 4 robots
  let comboCount = 0;
  const seenImages = new Set();
  for (const r of api.state.robots) {
    const idleView = api.resolveStageView(r.id);
    assert.ok(idleView.src && fs.existsSync(path.join(rootDir, idleView.src)));
    seenImages.add(idleView.src);

    const sc = api.SCENARIOS[r.scenarioId];
    const [q1, q2, q3, q4] = sc.questions;
    for (const o1 of q1.opts) {
      for (const o2 of q2.opts) {
        for (const o3 of q3.opts) {
          for (const o4 of q4.opts) {
            comboCount += 1;
            api.selectRobot(r.id);
            api.setParam(r.id, 'q1', o1);
            api.setParam(r.id, 'q2', o2);
            api.setParam(r.id, 'q3', o3);
            api.setParam(r.id, 'q4', o4);
            const v = api.resolveStageView(r.id);
            assert.ok(v.src && fs.existsSync(path.join(rootDir, v.src)), `invalid src for ${r.id}`);
            assert.ok(v.phase.length > 0 && v.detail.length > 0, `empty caption for ${r.id}`);
            assert.ok(Array.isArray(v.fx), 'fx must be an array');
            seenImages.add(v.src);
          }
        }
      }
    }
  }
  assert.equal(comboCount, 84, 'must cover all 84 combinations across 4 scenarios');

  // Verify explicit entity-focus reaches all remaining prop images (all 18 main images)
  api.resetAll();
  const explicitTouches = [
    ['unit-01', 'q1', '陶瓷杯'], ['unit-01', 'q2', '标准拉花'],
    ['unit-01', 'q2', '无拉花'], ['unit-01', 'q1', '外带纸杯'], ['unit-01', 'q1', '玻璃杯'],
    ['unit-02', 'q1', '吧台杯具'], ['unit-02', 'q1', '全区台面'],
    ['unit-02', 'q2', '桶装水'], ['unit-02', 'q2', '瓶装矿泉水'],
    ['unit-03', 'q1', '矿泉水'], ['unit-03', 'q1', '热茶与水'],
    ['unit-03', 'q2', '6 份'], ['unit-03', 'q2', '10 份'],
    ['unit-04', 'q1', '简体中文'], ['unit-04', 'q1', '中英双语'],
    ['unit-04', 'q4', '小盒子方案'], ['unit-04', 'q4', '全系产品']
  ];
  for (const [rid, k, val] of explicitTouches) {
    api.setParam(rid, k, val);
    seenImages.add(api.resolveStageView(rid).src);
  }
  assert.equal(seenImages.size, 18, `all 18 stage images must be reachable, got ${seenImages.size}`);
}

// 9. Conflict & click-order priority across all 4 robots
{
  const { api } = loadApp();

  // UNIT 01: paper cup -> no latte -> iced stays paper_cup + iced; back to ceramic remembers no latte
  api.setParam('unit-01', 'q1', '外带纸杯');
  api.setParam('unit-01', 'q2', '无拉花');
  api.setParam('unit-01', 'q4', '冰饮');
  let v = api.resolveStageView('unit-01');
  assert.equal(v.imageKey, 'unit-01:paper_cup');
  assert.ok(v.fx.includes('iced'));

  api.setParam('unit-01', 'q1', '陶瓷杯');
  v = api.resolveStageView('unit-01');
  assert.equal(v.imageKey, 'unit-01:ceramic_black');

  // Glass + 65℃ hot: uses warm-pill (never steam-hot) and explicit schematic note
  api.setParam('unit-01', 'q1', '玻璃杯');
  api.setParam('unit-01', 'q4', '65℃ 热');
  v = api.resolveStageView('unit-01');
  assert.equal(v.imageKey, 'unit-01:glass_iced');
  assert.ok(v.fx.includes('warm-pill'));
  assert.equal(v.fx.includes('steam-hot'), false);
  assert.ok(v.detail.includes('玻璃杯示意'));

  // UNIT 02: barrel water -> full desk clean -> quiet pace keeps desk_clean + steady, retains barrel water param
  api.setParam('unit-02', 'q2', '桶装水');
  api.setParam('unit-02', 'q1', '全区台面');
  api.setParam('unit-02', 'q3', '静音轻放');
  v = api.resolveStageView('unit-02');
  assert.equal(v.imageKey, 'unit-02:desk_clean');
  assert.ok(v.fx.includes('steady'));
  assert.equal(api.getTask('unit-02').params.q2, '桶装水');
  api.setParam('unit-02', 'q2', '桶装水');
  assert.equal(api.resolveStageView('unit-02').imageKey, 'unit-02:barrel_water');

  // UNIT 03: tea_water <-> 10 docs both directions preserve both params
  api.setParam('unit-03', 'q1', '热茶与水');
  assert.equal(api.resolveStageView('unit-03').imageKey, 'unit-03:tea_water');
  api.setParam('unit-03', 'q2', '10 份');
  assert.equal(api.resolveStageView('unit-03').imageKey, 'unit-03:docs_10');
  assert.equal(api.getTask('unit-03').params.q1, '热茶与水');
  api.setParam('unit-03', 'q1', '热茶与水');
  assert.equal(api.resolveStageView('unit-03').imageKey, 'unit-03:tea_water');
  assert.equal(api.getTask('unit-03').params.q2, '10 份');

  // UNIT 04: bilingual <-> skillbox_demo both directions preserve both params
  api.setParam('unit-04', 'q1', '中英双语');
  assert.equal(api.resolveStageView('unit-04').imageKey, 'unit-04:tablet_bilingual');
  api.setParam('unit-04', 'q4', '小盒子方案');
  assert.equal(api.resolveStageView('unit-04').imageKey, 'unit-04:skillbox_demo');
  assert.equal(api.getTask('unit-04').params.q1, '中英双语');
  api.setParam('unit-04', 'q1', '中英双语');
  assert.equal(api.resolveStageView('unit-04').imageKey, 'unit-04:tablet_bilingual');
  assert.equal(api.getTask('unit-04').params.q4, '小盒子方案');
}

// 10. Idle defaults, draft preview consistency, negation & non-clobbering time edits
{
  const { api } = loadApp();
  // First open & direct jump to config without action -> idle, zero tasks
  assert.equal(api.resolveStageView('unit-01').isIdle, true);
  assert.equal(api.getTask('unit-01'), null);
  api.setTab('config');
  assert.equal(api.resolveStageView('unit-01').isIdle, true);
  assert.equal(api.getTask('unit-01'), null);

  // Typing / quick preset previews without creating a task
  api.setTab('home');
  api.updateDraft('unit-01', '明天 08:30-09:30 外带纸杯不要拉花冰咖啡', true);
  assert.equal(api.getTask('unit-01'), null);
  const pv = api.resolveStageView('unit-01');
  assert.equal(pv.imageKey, 'unit-01:paper_cup');
  assert.equal(pv.phase, '待命');
  assert.ok(pv.fx.includes('iced'));

  // Clearing text returns to idle
  api.updateDraft('unit-01', '', true);
  assert.equal(api.resolveStageView('unit-01').isIdle, true);

  // Preview -> submitCommand carries parsed params into real task
  api.updateDraft('unit-01', '明天 09:00-10:00 给门口客人端外带纸杯无拉花', true);
  api.submitCommand();
  assert.equal(api.getTask('unit-01').params.q1, '外带纸杯');
  assert.equal(api.getTask('unit-01').params.q2, '无拉花');

  // Manually choose 玻璃杯 in 02, then edit ONLY time in 01 -> must NOT overwrite 玻璃杯
  api.setParam('unit-01', 'q1', '玻璃杯');
  api.updateDraft('unit-01', '明天 10:00-11:00 给门口客人端外带纸杯无拉花', true);
  assert.equal(api.getTask('unit-01').params.q1, '玻璃杯');
  assert.equal(api.fmtClock(api.getTask('unit-01').serviceStartMs), '12.05 10:00');

  // Explicit quick preset click (forcePreset: true) MUST reapply preset params even if keywords matched previously
  api.updateDraft('unit-01', '明天 08:30-09:30 给门口客人端一杯外带纸杯无拉花热美式', true, { forcePreset: true });
  assert.equal(api.getTask('unit-01').params.q1, '外带纸杯');
  assert.equal(api.getTask('unit-01').params.q2, '无拉花');

  // Negated entity exclusion: "不要纸杯，换陶瓷杯" must pick 陶瓷杯, "不要纸杯" alone must NOT pick 外带纸杯
  const pNegSwap = api.parseDraftParams('明天 09:00-10:00 不要纸杯，换陶瓷杯', 'coffee');
  assert.equal(pNegSwap.matchedParams.q1, '陶瓷杯');
  const pNegOnly = api.parseDraftParams('明天 09:00-10:00 不要纸杯', 'coffee');
  assert.equal(pNegOnly.matchedParams.q1, undefined);

  // Full numeric token boundary: "120 分钟" must NOT match "20 分钟"; "16 份" must NOT match "6 份"
  assert.equal(api.parseDraftParams('明天 09:30-11:30 展厅导览 120 分钟', 'showroom').matchedParams.q3, undefined);
  assert.equal(api.parseDraftParams('明天 09:30-11:30 展厅导览 20 分钟', 'showroom').matchedParams.q3, '20 分钟');
  assert.equal(api.parseDraftParams('明天 14:00-15:00 送 16 份资料', 'meeting').matchedParams.q2, undefined);
}

// 11. Invalid ID/option rejection & preparing param edit preserves readyAtMs
{
  const { api } = loadApp();
  api.setParam('unit-99', 'q1', '陶瓷杯');
  api.setParam('unit-01', 'q1', '不存在的杯子');
  assert.equal(Object.keys(api.state.tasks).length, 0);

  api.submitCommand();
  api.confirmAndTrain('unit-01');
  const origReady = api.getTask('unit-01').readyAtMs;
  api.setParam('unit-01', 'q1', '外带纸杯');
  assert.equal(api.getTask('unit-01').readyAtMs, origReady);
  assert.equal(api.resolveStageView('unit-01').phase, '云端训练');
  assert.equal(api.resolveStageView('unit-01').imageKey, 'unit-01:paper_cup');
}

// 12. DOM double-buffer race guard: stale late image is dropped & same-image click does not reset src
{
  const classListMock = () => {
    const s = new Set();
    return {
      add: (...a) => a.forEach((x) => s.add(x)),
      remove: (...a) => a.forEach((x) => s.delete(x)),
      toggle: (x, f) => (f ? s.add(x) : s.delete(x)),
      contains: (x) => s.has(x)
    };
  };
  const makeNode = (id) => ({
    id,
    dataset: {},
    style: { setProperty: () => {} },
    classList: classListMock(),
    textContent: '',
    innerHTML: '',
    parentElement: null,
    appendChild(child) { child.parentElement = this; },
    getBoundingClientRect: () => ({ left: 300, top: 100, width: 400, height: 400 }),
    getAttribute(k) { return k === 'src' ? this._src || null : null; },
    set src(v) { this._src = v; this.srcWrites = (this.srcWrites || 0) + 1; },
    get src() { return this._src || ''; },
    srcWrites: 0,
    complete: false,
    naturalWidth: 0
  });
  const nodes = {};
  [
    'topClock', 'btnSimJump', 'syncBadge', 'addBoxModal', 'flowBar',
    'homeLeft', 'homeRight', 'homeStageSlot', 'configLeft', 'configRight', 'configStageSlot',
    'robotStage', 'robotVisual', 'robotBreath', 'stageImgA', 'stageImgB',
    'stageFx', 'stageCaption', 'stageCapPhase', 'stageCapDetail', 'toastBar'
  ].forEach((id) => { nodes[id] = makeNode(id); });

  const mockDoc = {
    addEventListener: () => {},
    getElementById: (id) => nodes[id] || null,
    querySelectorAll: () => [],
    body: { dataset: {} }
  };

  const { api } = loadApp(mockDoc);
  // First render starts loading unit-01:idle into stageImgB (since activeBuf starts 'A')
  assert.equal(nodes.stageImgB.src, 'assets/stage/u01_00_idle.webp');
  nodes.stageImgB.complete = true; nodes.stageImgB.naturalWidth = 1024;
  nodes.stageImgB.onload();
  assert.equal(nodes.stageImgB.classList.contains('is-visible'), true);

  // Switch to paper cup (loads into stageImgA), then BEFORE stageImgA finishes, switch to glass_iced (loads into stageImgA again)
  api.setParam('unit-01', 'q1', '外带纸杯');
  const staleOnload = nodes.stageImgA.onload;
  assert.equal(nodes.stageImgA.src, 'assets/stage/u01_03_paper_cup.webp');

  api.setParam('unit-01', 'q1', '玻璃杯');
  assert.equal(nodes.stageImgA.src, 'assets/stage/u01_04_glass_iced.webp');
  const freshOnload = nodes.stageImgA.onload;

  // Stale callback fires late -> must NOT flip visibility
  staleOnload();
  assert.equal(nodes.stageImgA.classList.contains('is-visible'), false);

  // Fresh callback fires -> commits cleanly
  freshOnload();
  assert.equal(nodes.stageImgA.classList.contains('is-visible'), true);

  // Re-clicking same cup or changing state-only option (均衡) must NOT rewrite img src
  const writesBefore = nodes.stageImgA.srcWrites + nodes.stageImgB.srcWrites;
  api.setParam('unit-01', 'q3', '均衡');
  const writesAfter = nodes.stageImgA.srcWrites + nodes.stageImgB.srcWrites;
  assert.equal(writesAfter, writesBefore, 'state-only click must not reload same stage image');

  // Returning to already-shown image (glass_iced -> paper_cup pending -> back to glass_iced) MUST invalidate pending paper_cup!
  api.setParam('unit-01', 'q1', '外带纸杯');
  const staleReturnOnload = nodes.stageImgB.onload;
  assert.equal(nodes.stageImgB.src, 'assets/stage/u01_03_paper_cup.webp');
  api.setParam('unit-01', 'q1', '玻璃杯');
  staleReturnOnload();
  assert.equal(nodes.stageImgB.classList.contains('is-visible'), false, 'pending load must be invalidated when switching back to already-shown image');
  assert.equal(nodes.stageImgA.classList.contains('is-visible'), true);

  // Fast cross-robot switch (unit-01 -> unit-02 pending -> back to unit-01) MUST restore unit-01 visibility (never stay blank!)
  api.selectRobot('unit-02');
  assert.equal(nodes.stageImgA.classList.contains('is-visible'), false, 'old robot hides immediately when switching to another robot');
  const staleUnit02Onload = nodes.stageImgB.onload;
  api.selectRobot('unit-01');
  assert.equal(nodes.stageImgA.classList.contains('is-visible'), true, 'returning to unit-01 before unit-02 finishes must restore unit-01 visibility');
  staleUnit02Onload();
  assert.equal(nodes.stageImgB.classList.contains('is-visible'), false, 'stale unit-02 load must be dropped after returning to unit-01');
}

// 13. v3.0.0 showcase video manifest, size budget (<= 4 MiB total) & 5-act split-screen mapping
{
  const { api } = loadApp();
  let mp4Bytes = 0;
  let posterBytes = 0;
  assert.equal(api.SHOWCASE_SHOTS.length, 6, 'must define all 6 showcase shots');
  for (const s of api.SHOWCASE_SHOTS) {
    const mp4Path = path.join(rootDir, s.mp4);
    const posterPath = path.join(rootDir, s.poster);
    assert.ok(fs.existsSync(mp4Path), `missing showcase mp4: ${s.mp4}`);
    assert.ok(fs.existsSync(posterPath), `missing showcase poster: ${s.poster}`);
    mp4Bytes += fs.statSync(mp4Path).size;
    posterBytes += fs.statSync(posterPath).size;
  }
  assert.ok(mp4Bytes <= 4 * 1024 * 1024, `total showcase MP4s ${mp4Bytes} exceed 4 MiB web budget`);
  assert.ok(posterBytes <= 300 * 1024, `total showcase posters ${posterBytes} exceed 300 KiB budget`);

  for (const ch of api.CHAPTERS) {
    assert.ok(fs.existsSync(path.join(rootDir, ch.mp4)), `chapter mp4 must exist: ${ch.mp4}`);
    assert.ok(fs.existsSync(path.join(rootDir, ch.poster)), `chapter poster must exist: ${ch.poster}`);
  }

  // Verify 5-act automatic mapping across real software transitions
  api.setShowcaseMode(true);
  assert.equal(api.state.showcaseMode, true);
  assert.equal(api.resolveShowcaseShot().id, 'shot-01', 'Act 1 home idle -> shot-01');

  api.submitCommand();
  assert.equal(api.resolveShowcaseShot().id, 'shot-02', 'Act 2 config clarifying -> shot-02');

  api.confirmAndTrain('unit-01');
  assert.equal(api.resolveShowcaseShot().id, 'shot-03', 'Act 3 sync training/flashing -> shot-03');

  api.advance3Hours(true);
  assert.equal(api.resolveShowcaseShot().id, 'shot-03', 'Act 3 ready -> shot-03');

  api.jumpToWindow();
  assert.equal(api.resolveShowcaseShot().id, 'shot-04a', 'Act 4A executing starts at bar pickup');
  assert.equal(api.resolveShowcaseShot().autoChain, true);

  api.state.activeChapterId = 'ch-03';
  assert.equal(api.resolveShowcaseShot().id, 'shot-04b', 'Act 4B corridor walk');

  api.state.activeChapterId = 'ch-04';
  assert.equal(api.resolveShowcaseShot().id, 'shot-04c', 'Act 4C guest serve');

  api.markDone('unit-01');
  assert.equal(api.resolveShowcaseShot().id, 'shot-04c', 'Act 5 completed stays on serve conclusion');

  // Pinning a shot manually overrides live shot WITHOUT mutating activeChapterId, and switching tab clears pin cleanly
  api.state.activeChapterId = 'ch-02';
  api.pinShowcaseShot('shot-04b');
  assert.equal(api.resolveShowcaseShot().id, 'shot-04b');
  assert.equal(api.resolveShowcaseShot().pinned, true);
  assert.equal(api.state.activeChapterId, 'ch-02', 'pinning right showcase shot must NOT mutate left activeChapterId');
  api.setTab('home');
  assert.equal(api.resolveShowcaseShot().pinned, false);

  // Non-UNIT-01 robots must NEVER label UNIT 01's footage as CAM-02 茶水间实景
  api.selectRobot('unit-02');
  api.pinShowcaseShot('shot-04c');
  const u2Shot = api.resolveShowcaseShot();
  assert.equal(u2Shot.cam.includes('CAM-02'), false, 'UNIT 01 footage must not be mislabeled as CAM-02');
  assert.ok(u2Shot.cam.includes('参考画面：UNIT 01'), 'must explicitly label reference footage source');

  // Auto-walkthrough MUST preserve & restore user session (custom BOX-A05, tasks, uploadedMedia) on stop!
  api.resetAll();
  api.attachNewBox('二楼洽谈室', 'BOX-A05');
  api.submitCommand();
  api.state.uploadedMedia['unit-05'] = { url: 'blob:user-photo', type: 'image', name: 'real.jpg' };
  api.toggleAutoWalkthrough();
  assert.equal(api.state.showcaseAutoRunning, true);
  assert.equal(api.state.robots.length, 4, 'isolated walkthrough runs on standard 4 units');
  api.toggleAutoWalkthrough(); // stop & restore
  assert.equal(api.state.showcaseAutoRunning, false);
  assert.equal(api.state.robots.length, 5, 'stopping walkthrough must restore custom unit-05');
  assert.equal(api.state.uploadedMedia['unit-05']?.url, 'blob:user-photo', 'stopping walkthrough must preserve uploadedMedia');
  assert.ok(api.getTask('unit-05'), 'stopping walkthrough must restore unit-05 task');

  // Advancing into executing window via +3H (not only jumpToWindow) MUST initialize activeChapterId to ch-02!
  api.resetAll();
  api.updateDraft('unit-01', '明天下午 14:00-15:00 给门口 VIP 客人端玻璃杯冰饮', true, { forcePreset: true });
  api.submitCommand();
  api.confirmAndTrain('unit-01');
  api.advance3Hours(true); // 17:00
  api.state.activeChapterId = 'ch-03';
  for (let i = 0; i < 7; i++) api.advance3Hours(true); // +21h -> next day 14:00
  assert.equal(api.getTask('unit-01').status, 'executing');
  assert.equal(api.state.activeChapterId, 'ch-02', 'entering executing via +3H must start at ch-02 bar pickup');

  // Non-ceramic-hot-latte UNIT 01 tasks must explicitly mark fixed footage as ceramic hot latte sample
  assert.ok(api.resolveShowcaseShot().cam.includes('陶瓷杯热拿铁示例'), 'glass iced coffee must mark fixed ceramic hot latte footage as sample');
  assert.ok(api.resolveShowcaseShot().badge.includes('热拿铁示例'), 'glass iced badge must note sample footage');

  // Guard against stale hardcoded durations in config thumbnails or live player, and image upload occlusion
  assert.equal(html.includes('01:36'), false, 'live player must not hardcode stale 01:36 duration');
  assert.equal(html.includes('<span class="dur-badge">00:12</span>'), false, 'config thumbnails must read dynamic CHAPTERS durations');
  assert.ok(html.includes("${isImageUpload ? '' : `<video id=\"liveVideo\""), 'uploaded replacement image must not be occluded by a <video> element');
}

console.log('ALL 13 V3 END-TO-END, STAGE & SHOWCASE VIDEO GUARD TESTS PASSED');
