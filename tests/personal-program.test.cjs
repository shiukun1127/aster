const test = require('node:test');
const assert = require('node:assert/strict');
const { buildPersonalProgram } = require('../src/learning/personal-program');

const goals = [
  { id: 'math', title: '数学の演習', category: 'study', minutes: 30, daysOfWeek: [1, 2, 3, 4, 5], priority: 5, weeklyIncreaseMinutes: 5, maxMinutes: 45 },
  { id: 'journal', title: '短い振り返り', category: 'self-management', minutes: 10, daysOfWeek: [1, 2, 3, 4, 5, 6, 0], priority: 2 }
];

test('builds exactly 66 dated days and applies weekly progression without mutating inputs', () => {
  const before = JSON.stringify(goals);
  const result = buildPersonalProgram({ startDate: '2026-12-16', goals, dailyCapacityMinutes: 60, restDays: [0] });
  assert.equal(result.valid, true);
  assert.equal(result.previewOnly, true);
  assert.equal(result.days.length, 66);
  assert.equal(result.endDate, '2027-02-19');
  assert.equal(result.days[0].date, '2026-12-16');
  assert.equal(result.days[0].tasks.find(task => task.goalId === 'math').minutes, 30);
  assert.equal(result.days[7].tasks.find(task => task.goalId === 'math').minutes, 35);
  assert.equal(result.days[0].plannedMinutes <= 60, true);
  assert.equal(JSON.stringify(goals), before);
});

test('rest days contain no tasks and never create negative workload', () => {
  const result = buildPersonalProgram({ startDate: '2026-12-16', goals, dailyCapacityMinutes: 60, restDays: [0, 6] });
  const rest = result.days.filter(day => day.kind === 'rest');
  assert.ok(rest.length >= 18);
  assert.ok(rest.every(day => day.tasks.length === 0 && day.plannedMinutes === 0));
});

test('capacity overflow is deferred instead of exceeding the user budget', () => {
  const result = buildPersonalProgram({
    startDate: '2026-12-16',
    goals: [
      { id: 'a', title: 'A', category: 'study', minutes: 40, daysOfWeek: [3], priority: 5 },
      { id: 'b', title: 'B', category: 'creative', minutes: 40, daysOfWeek: [3], priority: 4 }
    ],
    dailyCapacityMinutes: 50
  });
  assert.equal(result.days[0].plannedMinutes, 40);
  assert.deepEqual(result.days[0].deferredGoalIds, ['b']);
});

test('returns a valid light day when the user chooses zero available minutes', () => {
  const result = buildPersonalProgram({ startDate: '2026-12-16', goals, dailyCapacityMinutes: 0 });
  assert.equal(result.valid, true);
  assert.equal(result.days[0].kind, 'light');
  assert.equal(result.days[0].tasks.length, 0);
});

test('rejects invalid dates, duplicate IDs, unsafe capacities, and malformed schedules', () => {
  assert.equal(buildPersonalProgram({ startDate: '2026-02-30', goals }).valid, false);
  assert.match(buildPersonalProgram({ startDate: '2026-12-16', goals: [goals[0], goals[0]] }).reason, /duplicate goal id/);
  assert.equal(buildPersonalProgram({ startDate: '2026-12-16', goals, dailyCapacityMinutes: 721 }).valid, false);
  assert.equal(buildPersonalProgram({ startDate: '2026-12-16', goals: [{ ...goals[0], daysOfWeek: [7] }] }).valid, false);
  assert.equal(buildPersonalProgram({ startDate: '2026-12-16', goals, durationDays: 30 }).valid, false);
});
