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

test('creates ASTER study-task drafts only after confirmation and only for selected days', () => {
  const { createApprovedStudyTaskDrafts } = require('../src/learning/personal-program');
  const program = buildPersonalProgram({
    startDate: '2026-12-16',
    goals: [
      { id: 'math', title: '数学の演習', category: 'study', subject: '数学', minutes: 30, daysOfWeek: [0, 1, 2, 3, 4, 5, 6] },
      { id: 'walk', title: '散歩', category: 'habit', minutes: 10, daysOfWeek: [0, 1, 2, 3, 4, 5, 6] }
    ],
    dailyCapacityMinutes: 60
  });
  assert.equal(createApprovedStudyTaskDrafts({ program, dayNumbers: [1] }).valid, false);
  const result = createApprovedStudyTaskDrafts({ program, confirmed: true, dayNumbers: [1] });
  assert.equal(result.valid, true);
  assert.equal(result.previewOnly, true);
  assert.equal(result.drafts.length, 1);
  assert.equal(result.drafts[0].date, '2026-12-16');
  assert.equal(result.drafts[0].subject, '数学');
  assert.equal(result.drafts[0].title, '数学の演習');
  assert.equal(result.drafts[0].done, false);
  assert.equal(result.skipped.length, 1);
  assert.equal(result.requiresCallerPersistence, true);
});

test('study-task draft adapter is idempotent against already imported IDs', () => {
  const { createApprovedStudyTaskDrafts } = require('../src/learning/personal-program');
  const program = buildPersonalProgram({
    startDate: '2026-12-16',
    goals: [{ id: 'english', title: '英単語', category: 'study', subject: '英語', minutes: 20, daysOfWeek: [3] }],
    dailyCapacityMinutes: 30
  });
  const first = createApprovedStudyTaskDrafts({ program, confirmed: true, dayNumbers: [1] });
  const second = createApprovedStudyTaskDrafts({
    program, confirmed: true, dayNumbers: [1], existingTasks: first.drafts
  });
  assert.equal(first.drafts.length, 1);
  assert.equal(second.drafts.length, 0);
  assert.match(second.skipped[0].reason, /already imported/);
});

test('study-task draft adapter limits selected days and never mutates the program', () => {
  const { createApprovedStudyTaskDrafts } = require('../src/learning/personal-program');
  const program = buildPersonalProgram({
    startDate: '2026-12-16',
    goals: [{ id: 'english', title: '英単語', category: 'study', minutes: 20, daysOfWeek: [0, 1, 2, 3, 4, 5, 6] }],
    dailyCapacityMinutes: 30
  });
  const before = JSON.stringify(program);
  assert.equal(createApprovedStudyTaskDrafts({ program, confirmed: true, dayNumbers: Array.from({ length: 15 }, (_, i) => i + 1) }).valid, false);
  const result = createApprovedStudyTaskDrafts({ program, confirmed: true, dayNumbers: [1, 2] });
  assert.equal(result.drafts.length, 2);
  assert.equal(JSON.stringify(program), before);
});



test('weekly view exposes day/task status and accurate totals without persisting changes', () => {
  const { getPersonalProgramWeekView } = require('../src/learning/personal-program');
  const program = buildPersonalProgram({
    startDate: '2026-12-16',
    goals: [
      { id: 'study', title: '英単語', category: 'study', subject: '英語', minutes: 20, daysOfWeek: [0, 1, 2, 3, 4, 5, 6] },
      { id: 'habit', title: '机を片付ける', category: 'habit', minutes: 5, daysOfWeek: [1, 3, 5] }
    ],
    dailyCapacityMinutes: 40,
    restDays: [0]
  });
  const before = JSON.stringify(program);
  const result = getPersonalProgramWeekView({
    program, weekNumber: 1, completedTaskIds: [program.days[0].tasks[0].id]
  });
  assert.equal(result.valid, true);
  assert.equal(result.previewOnly, true);
  assert.equal(result.days.length, 7);
  assert.equal(result.days[0].tasks[0].status, 'completed');
  assert.equal(result.days[0].completed, false);
  assert.equal(result.summary.completedTaskCount, 1);
  assert.equal(result.summary.restDays, 1);
  assert.equal(result.summary.taskCount, 9);
  assert.equal(JSON.stringify(program), before);
});

test('weekly view supports the short final week and rejects invalid evidence or malformed data', () => {
  const { getPersonalProgramWeekView } = require('../src/learning/personal-program');
  const program = buildPersonalProgram({
    startDate: '2026-12-16',
    goals: [{ id: 'daily', title: '学習', category: 'study', minutes: 20, daysOfWeek: [0, 1, 2, 3, 4, 5, 6] }],
    dailyCapacityMinutes: 30
  });
  assert.equal(getPersonalProgramWeekView({ program, weekNumber: 10 }).days.length, 3);
  assert.equal(getPersonalProgramWeekView({ program, weekNumber: 0 }).valid, false);
  assert.equal(getPersonalProgramWeekView({ program, weekNumber: 1, completedTaskIds: [1] }).valid, false);
  const malformed = { ...program, days: program.days.slice() };
  malformed.days[0] = { ...malformed.days[0], tasks: [{ id: '' }] };
  assert.equal(getPersonalProgramWeekView({ program: malformed, weekNumber: 1 }).valid, false);
});


test('weekly review recommends only small, evidence-based changes and leaves rest days neutral', () => {
  const { recommendPersonalProgramAdjustments } = require('../src/learning/personal-program');
  const program = buildPersonalProgram({
    startDate: '2026-12-16',
    goals: [
      { id: 'strong', title: '英単語', category: 'study', minutes: 20, daysOfWeek: [1, 2, 3, 4, 5, 6] },
      { id: 'hard', title: '数学', category: 'study', minutes: 30, daysOfWeek: [1, 2, 3, 4, 5, 6] }
    ],
    dailyCapacityMinutes: 60,
    restDays: [0]
  });
  const before = JSON.stringify(program);
  const weekTasks = program.days.slice(0, 7).flatMap(day => day.tasks);
  const completed = weekTasks.filter(task => task.goalId === 'strong').map(task => task.id)
    .concat(weekTasks.filter(task => task.goalId === 'hard').slice(0, 2).map(task => task.id));
  const result = recommendPersonalProgramAdjustments({
    program, weekNumber: 1, completedTaskIds: completed
  });
  assert.equal(result.valid, true);
  assert.equal(result.previewOnly, true);
  assert.equal(result.requiresUserConfirmation, true);
  assert.equal(result.recommendations.find(item => item.goalId === 'strong').action, 'increase');
  assert.equal(result.recommendations.find(item => item.goalId === 'strong').suggestedMinutes, 22);
  assert.equal(result.recommendations.find(item => item.goalId === 'hard').action, 'reduce');
  assert.equal(result.recommendations.find(item => item.goalId === 'hard').suggestedMinutes, 27);
  assert.equal(JSON.stringify(program), before);
});

test('weekly review asks for more evidence when a goal has fewer than four tasks', () => {
  const { recommendPersonalProgramAdjustments } = require('../src/learning/personal-program');
  const program = buildPersonalProgram({
    startDate: '2026-12-16',
    goals: [{ id: 'rare', title: '週2回の復習', category: 'study', minutes: 20, daysOfWeek: [1, 4] }],
    dailyCapacityMinutes: 30,
    restDays: [0, 6]
  });
  const result = recommendPersonalProgramAdjustments({ program, weekNumber: 1 });
  assert.equal(result.recommendations[0].action, 'gather-evidence');
  assert.equal(result.recommendations[0].suggestedMinutes, 20);
});


test('next program draft applies only explicitly accepted weekly recommendations', () => {
  const { buildNextProgramDraft } = require('../src/learning/personal-program');
  const goals = [
    { id: 'strong', title: '英単語', category: 'study', minutes: 20, daysOfWeek: [1, 2, 3, 4, 5, 6], maxMinutes: 50 },
    { id: 'steady', title: '古文', category: 'study', minutes: 15, daysOfWeek: [1, 2, 3, 4, 5, 6], maxMinutes: 40 }
  ];
  const program = buildPersonalProgram({ startDate: '2026-12-16', goals, dailyCapacityMinutes: 60, restDays: [0] });
  const weekTasks = program.days.slice(0, 7).flatMap(day => day.tasks);
  const completedTaskIds = weekTasks.filter(task => task.goalId === 'strong').map(task => task.id);
  const before = JSON.stringify({ goals, program });
  const result = buildNextProgramDraft({
    program, goals, weekNumber: 1, completedTaskIds,
    acceptedGoalIds: ['strong'], dailyCapacityMinutes: 60, restDays: [0]
  });
  assert.equal(result.valid, true);
  assert.equal(result.previewOnly, true);
  assert.equal(result.requiresUserConfirmation, true);
  assert.equal(result.startDate, '2026-12-23');
  assert.deepEqual(result.acceptedGoalIds, ['strong']);
  assert.equal(result.program.days[1].tasks.find(task => task.goalId === 'strong').minutes, 22);
  assert.equal(result.program.days[1].tasks.find(task => task.goalId === 'steady').minutes, 15);
  assert.equal(JSON.stringify({ goals, program }), before);
});

test('next program draft rejects unknown accepted goals and does not allow a week after day 66', () => {
  const { buildNextProgramDraft } = require('../src/learning/personal-program');
  const goals = [{ id: 'g1', title: '復習', category: 'study', minutes: 20, daysOfWeek: [1, 2, 3, 4, 5, 6] }];
  const program = buildPersonalProgram({ startDate: '2026-12-16', goals, dailyCapacityMinutes: 30 });
  assert.equal(buildNextProgramDraft({ program, goals, weekNumber: 1, acceptedGoalIds: ['missing'] }).valid, false);
  assert.equal(buildNextProgramDraft({ program, goals, weekNumber: 10 }).valid, false);
});
