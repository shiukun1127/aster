'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const bridge = require('../src/ai/browser-bridge.cjs');
const registry = require('../src/ai/agents.cjs');

const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
const match = html.match(/function createAsterLocalAiRequest\(agent,task,requestId,constraints=\{\}\)\{[\s\S]*?\n\}/);
assert.ok(match, 'app-shell local AI entry point must exist');

function harness(overrides = {}) {
  const state = {
    db: {
      records: [{ id: 'r1', date: '2026-12-13', subject: '英語', content: '長文読解', minutes: 60 }],
      reports: [], studyTasks: [], bosses: [], claimed: {}, reviews: [], mistakes: [], curricula: []
    },
    storageRecoveryRequired: false,
    storageConflictDetected: false
  };
  Object.assign(state, overrides);
  const window = { ASTERLocalAiBridge: bridge };
  const create = vm.runInNewContext(match[0] + '; createAsterLocalAiRequest', {
    window,
    db: state.db,
    storageRecoveryRequired: state.storageRecoveryRequired,
    storageConflictDetected: state.storageConflictDetected,
    iso: () => '2026-12-13',
    Date
  });
  return { create, window, state };
}

test('app shell loads the read model and bridge before its main inline application script', () => {
  const registryTag = '<script src="src/ai/agents.js"></script>';
  const readModelTag = '<script src="src/ai/aster-read-model.js"></script>';
  const bridgeTag = '<script src="src/ai/browser-bridge.js"></script>';
  const mainInline = '<script>\nconst SUBJECTS=';
  assert.ok(html.includes(registryTag));
  assert.ok(html.includes(readModelTag));
  assert.ok(html.includes(bridgeTag));
  assert.ok(html.indexOf(registryTag) < html.indexOf(readModelTag));
  assert.ok(html.indexOf(readModelTag) < html.indexOf(bridgeTag));
  assert.ok(html.indexOf(bridgeTag) < html.indexOf(mainInline));
});

test('app-shell entry point creates a request from current db without exposing raw notes', () => {
  const h = harness();
  const before = JSON.stringify(h.state.db);
  const request = h.create('ANALYST', 'study.analyze', 'shell_req_01', { locale: 'ja-JP' });
  assert.equal(request.agent, 'ANALYST');
  assert.equal(request.context.learning.current_7_days.total_minutes, 60);
  assert.equal(JSON.stringify(request).includes('長文読解'), false);
  assert.equal(JSON.stringify(h.state.db), before);
  assert.equal(typeof h.window.ASTERLocalAiBridge.createLocalAgentRequest, 'function');
});

test('app-shell entry point blocks AI access during storage recovery or tab conflict', () => {
  assert.throws(() => harness({ storageRecoveryRequired: true }).create('ANALYST', 'study.analyze', 'r1'), /recovery mode/);
  assert.throws(() => harness({ storageConflictDetected: true }).create('ANALYST', 'study.analyze', 'r2'), /changed in another tab/);
});

test('app-shell entry point preserves per-agent task authorization', () => {
  const h = harness();
  assert.throws(() => h.create('TUTOR', 'study.analyze', 'r3'), /not registered for this agent/);
});

test('app-shell entry point is local-only and contains no transport or storage write path', () => {
  const entryPoint = match[0];
  for (const forbidden of ['fetch(', 'XMLHttpRequest', 'sendBeacon', 'localStorage', 'sessionStorage']) {
    assert.equal(entryPoint.includes(forbidden), false, 'app-shell AI entry point must not use ' + forbidden);
  }
});

test('all inline application scripts and browser AI modules parse as JavaScript', () => {
  const inlineScripts = [...html.matchAll(/<script[^>]*>([\s\S]*?)<\/script>/gi)]
    .map(match => match[1])
    .filter(source => source.trim().length > 0);
  assert.ok(inlineScripts.length > 0, 'main application script should be present');
  inlineScripts.forEach((source, index) => {
    assert.doesNotThrow(() => new vm.Script(source, { filename: 'index.inline.' + index + '.js' }));
  });
  for (const relative of ['src/ai/agents.js', 'src/ai/aster-read-model.js', 'src/ai/browser-bridge.js']) {
    const source = fs.readFileSync(path.join(__dirname, '..', relative), 'utf8');
    assert.doesNotThrow(() => new vm.Script(source, { filename: relative }));
  }
});

test('browser globals resolve the same canonical registry and bridge without CommonJS', () => {
  const context = {};
  for (const relative of ['src/ai/agents.js', 'src/ai/aster-read-model.js', 'src/ai/browser-bridge.js']) {
    const source = fs.readFileSync(path.join(__dirname, '..', relative), 'utf8');
    vm.runInNewContext(source, context, { filename: relative });
  }
  assert.ok(context.ASTERAgentRegistry);
  assert.ok(context.ASTERLocalAiBridge);
  assert.deepEqual(
    Object.keys(context.ASTERLocalAiBridge.AGENT_TASKS).sort(),
    Object.keys(context.ASTERAgentRegistry.AGENTS).sort()
  );
  assert.deepEqual(
    Array.from(context.ASTERLocalAiBridge.AGENT_TASKS.TUTOR),
    Array.from(context.ASTERAgentRegistry.AGENTS.TUTOR.tasks)
  );
});
