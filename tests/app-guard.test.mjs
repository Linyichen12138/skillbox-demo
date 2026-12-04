import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const html = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const scripts = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)];
assert.ok(scripts.length >= 1, 'index.html must contain inline script');

function loadApp() {
  const timers = new Map();
  let nextId = 1;
  const fakeWindow = { matchMedia: () => ({ matches: false }) };
  const fakeDoc = {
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
    requestAnimationFrame: () => 0,
    performance: { now: () => 0 },
    console, Date, Math, Object, Array, String, Number, Boolean,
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
  assert.equal(api.state.activeChapterId, 'ch-03');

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

// 3. Reopening a ready task forces re-confirmation & re-flash
{
  const { api } = loadApp();
  api.selectRobot('unit-01');
  api.submitCommand();
  api.confirmAndTrain('unit-01');
  api.advance3Hours(true);
  assert.equal(api.getTask('unit-01').status, 'ready');
  api.reopenForReedit('unit-01');
  assert.equal(api.getTask('unit-01').status, 'clarifying');
  assert.equal(api.getTask('unit-01').flashProgress, 0);
  assert.equal(api.state.activeTab, 'config');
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

// 5. Devices module: attaching a new dorsal SkillBox adds unit-05 and selects it cleanly
{
  const { api } = loadApp();
  assert.equal(api.state.robots.length, 4);
  api.attachNewBox('二楼洽谈室', 'BOX-A05');
  assert.equal(api.state.robots.length, 5);
  assert.equal(api.state.selectedRobotId, 'unit-05');
  assert.equal(api.getRobot('unit-05').boxId, 'BOX-A05');
  assert.equal(api.state.activeTab, 'home');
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

// 7. Regression guards:
//    (a) <body> must NEVER carry data-tab (prevents closest('[data-tab]') from hijacking every click)
//    (b) .opt-btn:hover must exclude .is-active so hovering a freshly clicked active pill never overrides its active fill
{
  assert.equal(/<body[^>]*\bdata-tab=/.test(html), false, '<body> must use data-active-screen, never data-tab, or closest("[data-tab]") will swallow all clicks');
  assert.equal(/closest\(['"]\[data-tab\]['"]\)/.test(html), false, 'use button[data-tab] in click delegation instead of bare [data-tab]');
  assert.equal(/\.opt-btn:hover:not\(:disabled\)\s*\{/.test(html), false, '.opt-btn:hover must also exclude :not(.is-active) so specificity never overrides .is-active');
}

console.log('ALL 7 COMPLETE END-TO-END SKILLBOX GUARD TESTS PASSED');
