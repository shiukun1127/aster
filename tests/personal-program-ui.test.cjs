'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
const ui = fs.readFileSync(path.join(__dirname, '..', 'src', 'ux', 'personal-program-ui.js'), 'utf8');
const engine = fs.readFileSync(path.join(__dirname, '..', 'src', 'learning', 'personal-program.js'), 'utf8');

test('66-day program is reachable from the Home and app menu', () => {
  assert.match(html, /<section id="program" class="page">/);
  assert.match(html, /onclick="go\('program'\)"/);
  assert.match(html, /menuGo\('program'\)/);
  assert.match(html, /id="homeProgramDay"/);
  assert.match(ui, /function updateHomeLink/);
  assert.match(html, /src="\.\/src\/ux\/personal-program-ui\.js"/);
});

test('personal onboarding requires a preview and explicit confirmation before persistence', () => {
  assert.match(ui, /id="asterProgramForm"/);
  assert.match(ui, /data-program-action="confirm"/);
  assert.match(ui, /function confirmDraft\(\)/);
  assert.match(ui, /db\.personalProgram=Object\.assign\(\{version:1,status:'active',completedTaskIds:\[\]\},draft\)/);
  assert.match(ui, /data-program-action="cancel-preview"/);
});

test('66-day progress is built from the shared learning engine, not a duplicate planner', () => {
  assert.match(html, /src="\.\/src\/learning\/personal-program\.js"/);
  assert.match(ui, /api\(\)\.buildPersonalProgram/);
  assert.match(ui, /api\(\)\.summarizePersonalProgramProgress/);
  assert.match(engine, /function buildPersonalProgram/);
  assert.match(engine, /function summarizePersonalProgramProgress/);
});

test('study goals are added through the existing planner and linked study-record form', () => {
  assert.match(ui, /createApprovedStudyTaskDrafts/);
  assert.match(ui, /recordStudyTaskId/);
  assert.match(ui, /programGoalId/);
  assert.match(ui, /programDay/);
  assert.match(ui, /function startStudy/);
  assert.match(ui, /記録済み/);
});

test('confirmed program data is included in persistence validation and legacy defaults', () => {
  assert.match(html, /personalProgram:null/);
  assert.match(html, /'personalProgram','storyRead','studyTasks'/);
  assert.match(html, /invalid personalProgram/);
  assert.match(html, /personalProgram validator unavailable/);
});

test('non-study completion uses existing reward accounting and has no missed-day penalty', () => {
  assert.match(ui, /personal-program:'\+id/);
  assert.match(ui, /exp:15,coins:3/);
  assert.match(ui, /休息日/);
  assert.doesNotMatch(ui, /penalty|罰則|未達ペナルティ/);
});

test('66-day route exposes a navigable weekly progress view from the shared learning projection', () => {
  assert.match(ui, /function renderWeekProgress/);
  assert.match(ui, /getPersonalProgramWeekView/);
  assert.match(ui, /data-program-action="week-prev"/);
  assert.match(ui, /data-program-action="week-next"/);
  assert.match(ui, /data-program-action="week-current"/);
  assert.match(ui, /program-week-grid/);
  assert.match(engine, /function getPersonalProgramWeekView/);
});
