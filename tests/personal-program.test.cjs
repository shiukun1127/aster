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


test('summarizes progress, ignores rest days, and unlocks Life Reset-style milestones', () => {
  const { summarizePersonalProgramProgress } = require('../src/learning/personal-program');
  const program = buildPersonalProgram({
    startDate: '2026-12-16',
    goals: [{ id: 'daily', title: '今日の学習', category: 'study', minutes: 20, daysOfWeek: [0, 1, 2, 3, 4, 5, 6] }],
    dailyCapacityMinutes: 30,
    restDays: [0]
  });
  const completed = program.days.filter(day => day.kind === 'active').map(day => day.tasks[0].id);
  const result = summarizePersonalProgramProgress({ program, completedTaskIds: completed, today: '2026-12-23' });
  assert.equal(result.valid, true);
  assert.equal(result.dayNumber, 8);
  assert.equal(result.completedDayCount, 7);
  assert.equal(result.currentStreak, 7);
  assert.equal(result.longestStreak, 7);
  assert.equal(result.taskCompletionRate, 100);
  assert.equal(result.achievements.find(item => item.id === 'streak-7').unlocked, true);
  assert.equal(result.achievements.find(item => item.id === 'program-day-7').unlocked, true);
});

test('does not count an unfinished current day as a missed day', () => {
  const { summarizePersonalProgramProgress } = require('../src/learning/personal-program');
  const program = buildPersonalProgram({
    startDate: '2026-12-16',
    goals: [{ id: 'daily', title: '今日の学習', category: 'study', minutes: 20, daysOfWeek: [0, 1, 2, 3, 4, 5, 6] }],
    dailyCapacityMinutes: 30,
    restDays: [0]
  });
  const completed = program.days.filter(day => day.kind === 'active' && day.day < 8).map(day => day.tasks[0].id);
  const result = summarizePersonalProgramProgress({ program, completedTaskIds: completed, today: '2026-12-23' });
  assert.equal(result.currentStreak, 6);
  assert.equal(result.dayNumber, 8);
});

test('a missed previous active day ends the current streak without erasing the best streak', () => {
  const { summarizePersonalProgramProgress } = require('../src/learning/personal-program');
  const program = buildPersonalProgram({
    startDate: '2026-12-16',
    goals: [{ id: 'daily', title: '今日の学習', category: 'study', minutes: 20, daysOfWeek: [0, 1, 2, 3, 4, 5, 6] }],
    dailyCapacityMinutes: 30,
    restDays: [0]
  });
  const completed = program.days.filter(day => day.kind === 'active' && day.day < 7).map(day => day.tasks[0].id);
  const result = summarizePersonalProgramProgress({ program, completedTaskIds: completed, today: '2026-12-23' });
  assert.equal(result.currentStreak, 0);
  assert.equal(result.longestStreak, 5);
});

test('rejects malformed progress evidence and keeps unknown IDs out of completion counts', () => {
  const { summarizePersonalProgramProgress } = require('../src/learning/personal-program');
  const program = buildPersonalProgram({
    startDate: '2026-12-16',
    goals: [{ id: 'daily', title: '今日の学習', category: 'study', minutes: 20, daysOfWeek: [0, 1, 2, 3, 4, 5, 6] }],
    dailyCapacityMinutes: 30
  });
  assert.equal(summarizePersonalProgramProgress({ program, completedTaskIds: ['not-a-task'], today: '2026-12-16' }).unknownCompletedTaskCount, 1);
  assert.equal(summarizePersonalProgramProgress({ program, completedTaskIds: [1], today: '2026-12-16' }).valid, false);
  assert.equal(summarizePersonalProgramProgress({ program: {}, today: '2026-12-16' }).valid, false);
});
