'use strict';

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;
const CATEGORIES = new Set(['study', 'habit', 'rest', 'creative', 'self-management']);

function isIsoDate(value) {
  if (typeof value !== 'string' || !ISO_DATE.test(value)) return false;
  const date = new Date(value + 'T00:00:00.000Z');
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

function shiftIsoDate(date, days) {
  const value = new Date(date + 'T00:00:00.000Z');
  value.setUTCDate(value.getUTCDate() + days);
  return value.toISOString().slice(0, 10);
}

function validateGoal(goal, index) {
  const prefix = 'goals[' + index + ']';
  if (!goal || typeof goal !== 'object' || Array.isArray(goal)) return prefix + ' must be an object';
  if (typeof goal.id !== 'string' || !goal.id.trim() || goal.id.length > 80) return prefix + '.id must be a non-empty string up to 80 characters';
  if (typeof goal.title !== 'string' || !goal.title.trim() || goal.title.length > 100) return prefix + '.title must be a non-empty string up to 100 characters';
  if (goal.subject !== undefined && (typeof goal.subject !== 'string' || !goal.subject.trim() || goal.subject.length > 80)) return prefix + '.subject must be a non-empty string up to 80 characters';
  if (!CATEGORIES.has(goal.category)) return prefix + '.category is unsupported';
  if (!Number.isInteger(goal.minutes) || goal.minutes < 1 || goal.minutes > 360) return prefix + '.minutes must be an integer from 1 to 360';
  if (!Array.isArray(goal.daysOfWeek) || goal.daysOfWeek.length < 1 || goal.daysOfWeek.some(day => !Number.isInteger(day) || day < 0 || day > 6)) {
    return prefix + '.daysOfWeek must contain weekday numbers from 0 to 6';
  }
  if (new Set(goal.daysOfWeek).size !== goal.daysOfWeek.length) return prefix + '.daysOfWeek must not contain duplicates';
  if (goal.priority !== undefined && (!Number.isInteger(goal.priority) || goal.priority < 1 || goal.priority > 5)) return prefix + '.priority must be an integer from 1 to 5';
  if (goal.weeklyIncreaseMinutes !== undefined && (!Number.isInteger(goal.weeklyIncreaseMinutes) || goal.weeklyIncreaseMinutes < 0 || goal.weeklyIncreaseMinutes > 30)) {
    return prefix + '.weeklyIncreaseMinutes must be an integer from 0 to 30';
  }
  if (goal.maxMinutes !== undefined && (!Number.isInteger(goal.maxMinutes) || goal.maxMinutes < goal.minutes || goal.maxMinutes > 360)) {
    return prefix + '.maxMinutes must be between the base minutes and 360';
  }
  return null;
}

/**
 * Build a read-only, user-approved 66-day personal-program draft.
 * It creates suggestions only: callers must ask the user to confirm before
 * persisting tasks or connecting them to EXP, quests, or study records.
 *
 * Weekday numbers follow JavaScript convention: Sunday=0 ... Saturday=6.
 * Rest days are explicit and never create goal tasks. A goal's optional
 * weeklyIncreaseMinutes is capped by maxMinutes and applied once per 7-day
 * block; it never overrides the user's daily capacity.
 */
function buildPersonalProgram({
  startDate,
  goals,
  dailyCapacityMinutes = 120,
  restDays = [],
  durationDays = 66
} = {}) {
  if (!isIsoDate(startDate)) return { valid: false, reason: 'startDate must be a valid ISO date' };
  if (!Array.isArray(goals) || goals.length < 1 || goals.length > 30) {
    return { valid: false, reason: 'goals must be an array containing 1 to 30 goals' };
  }
  if (!Number.isInteger(dailyCapacityMinutes) || dailyCapacityMinutes < 0 || dailyCapacityMinutes > 720) {
    return { valid: false, reason: 'dailyCapacityMinutes must be an integer from 0 to 720' };
  }
  if (!Number.isInteger(durationDays) || durationDays !== 66) {
    return { valid: false, reason: 'durationDays must be exactly 66' };
  }
  if (!Array.isArray(restDays) || restDays.some(day => !Number.isInteger(day) || day < 0 || day > 6) || new Set(restDays).size !== restDays.length) {
    return { valid: false, reason: 'restDays must contain unique weekday numbers from 0 to 6' };
  }

  const ids = new Set();
  for (let index = 0; index < goals.length; index += 1) {
    const error = validateGoal(goals[index], index);
    if (error) return { valid: false, reason: error };
    if (ids.has(goals[index].id)) return { valid: false, reason: 'duplicate goal id: ' + goals[index].id };
    ids.add(goals[index].id);
  }

  const orderedGoals = goals.slice().sort((a, b) =>
    (b.priority || 3) - (a.priority || 3) || a.id.localeCompare(b.id)
  );
  const days = [];
  for (let dayIndex = 0; dayIndex < 66; dayIndex += 1) {
    const date = shiftIsoDate(startDate, dayIndex);
    const weekday = new Date(date + 'T00:00:00.000Z').getUTCDay();
    const week = Math.floor(dayIndex / 7) + 1;
    if (restDays.includes(weekday)) {
      days.push({ day: dayIndex + 1, date, week, weekday, kind: 'rest', tasks: [], deferredGoalIds: [], plannedMinutes: 0, capacityMinutes: dailyCapacityMinutes });
      continue;
    }

    let remaining = dailyCapacityMinutes;
    const tasks = [];
    const deferredGoalIds = [];
    for (const goal of orderedGoals) {
      if (!goal.daysOfWeek.includes(weekday)) continue;
      const increase = (goal.weeklyIncreaseMinutes || 0) * (week - 1);
      const minutes = Math.min(goal.maxMinutes === undefined ? goal.minutes + increase : goal.maxMinutes, goal.minutes + increase);
      if (minutes > remaining) {
        deferredGoalIds.push(goal.id);
        continue;
      }
      tasks.push({
        id: 'program:' + goal.id + ':day:' + (dayIndex + 1),
        goalId: goal.id,
        title: goal.title.trim(),
        category: goal.category,
        ...(goal.subject ? { subject: goal.subject.trim() } : {}),
        minutes,
        status: 'suggested'
      });
      remaining -= minutes;
    }
    days.push({
      day: dayIndex + 1,
      date,
      week,
      weekday,
      kind: tasks.length ? 'active' : 'light',
      tasks,
      deferredGoalIds,
      plannedMinutes: dailyCapacityMinutes - remaining,
      capacityMinutes: dailyCapacityMinutes
    });
  }

  return {
    valid: true,
    previewOnly: true,
    durationDays: 66,
    startDate,
    endDate: days[65].date,
    days,
    summary: {
      activeDays: days.filter(day => day.kind === 'active').length,
      restDays: days.filter(day => day.kind === 'rest').length,
      lightDays: days.filter(day => day.kind === 'light').length,
      suggestedTaskCount: days.reduce((sum, day) => sum + day.tasks.length, 0),
      deferredTaskCount: days.reduce((sum, day) => sum + day.deferredGoalIds.length, 0)
    }
  };
}


/**
 * Summarize a 66-day program against explicit completed task IDs.
 *
 * This is deliberately a projection over the preview and existing completion
 * evidence. It does not award EXP, mutate tasks, or persist streak state.
 * Rest/light days do not break a streak. An unfinished current day is not
 * treated as a miss until the next day, and no missed day causes a penalty.
 */
function summarizePersonalProgramProgress({ program, completedTaskIds = [], today } = {}) {
  if (!program || typeof program !== 'object' || program.valid !== true ||
      program.durationDays !== 66 || !Array.isArray(program.days) || program.days.length !== 66) {
    return { valid: false, reason: 'program must be a valid 66-day personal program' };
  }
  if (!isIsoDate(today)) return { valid: false, reason: 'today must be a valid ISO date' };
  if (!Array.isArray(completedTaskIds) ||
      completedTaskIds.some(id => typeof id !== 'string' || !id.trim())) {
    return { valid: false, reason: 'completedTaskIds must be an array of non-empty strings' };
  }

  const completed = new Set(completedTaskIds);
  const validTaskIds = new Set();
  const dayRows = [];
  let plannedTaskCount = 0;
  let completedTaskCount = 0;
  let completedDayCount = 0;
  let currentStreak = 0;
  let longestStreak = 0;
  let streak = 0;

  for (const day of program.days) {
    if (!day || !isIsoDate(day.date) || !Array.isArray(day.tasks)) {
      return { valid: false, reason: 'program contains a malformed day' };
    }
    const tasks = day.tasks;
    for (const task of tasks) {
      if (!task || typeof task.id !== 'string' || !task.id.trim()) {
        return { valid: false, reason: 'program contains a malformed task' };
      }
      validTaskIds.add(task.id);
    }
    if (day.date > today) continue;

    const doneCount = tasks.filter(task => completed.has(task.id)).length;
    plannedTaskCount += tasks.length;
    completedTaskCount += doneCount;
    const qualifies = day.kind === 'active' && tasks.length > 0 &&
      doneCount >= Math.min(2, tasks.length);
    if (qualifies) completedDayCount += 1;
    dayRows.push({ ...day, completedTaskCount: doneCount, completed: qualifies });

    // Rest and intentionally light days preserve the streak without requiring
    // a task. An incomplete current day remains open until tomorrow.
    if (day.kind === 'rest' || day.kind === 'light') continue;
    if (day.date === today && !qualifies) continue;
    if (qualifies) {
      streak += 1;
      longestStreak = Math.max(longestStreak, streak);
      currentStreak = streak;
    } else {
      streak = 0;
      currentStreak = 0;
    }
  }

  const lastDay = dayRows.length ? dayRows[dayRows.length - 1] : null;
  const elapsedDays = dayRows.length;
  const dayNumber = today < program.startDate ? 0 : Math.min(66,
    Math.floor((new Date(today + 'T00:00:00.000Z').getTime() -
      new Date(program.startDate + 'T00:00:00.000Z').getTime()) / 86400000) + 1);
  const completedProgramDays = new Set(dayRows.filter(day => day.completed).map(day => day.day));
  const milestones = [
    { id: 'first-step', title: '最初の一歩', type: 'completed-days', threshold: 1, unlocked: completedDayCount >= 1 },
    { id: 'streak-7', title: '7日間の継続', type: 'streak', threshold: 7, unlocked: longestStreak >= 7 },
    { id: 'streak-14', title: '14日間の継続', type: 'streak', threshold: 14, unlocked: longestStreak >= 14 },
    { id: 'streak-33', title: '33日間の継続', type: 'streak', threshold: 33, unlocked: longestStreak >= 33 },
    { id: 'streak-66', title: '66日間の継続', type: 'streak', threshold: 66, unlocked: longestStreak >= 66 },
    { id: 'program-day-7', title: '第1週の到達', type: 'program-day', threshold: 7, unlocked: completedProgramDays.has(7) },
    { id: 'program-day-33', title: '折り返し地点', type: 'program-day', threshold: 33, unlocked: completedProgramDays.has(33) },
    { id: 'program-day-66', title: '66日プログラム完走', type: 'program-day', threshold: 66, unlocked: completedProgramDays.has(66) }
  ];

  return {
    valid: true,
    previewOnly: true,
    dayNumber,
    elapsedDays,
    remainingDays: Math.max(0, 66 - dayNumber),
    completedDayCount,
    plannedTaskCount,
    completedTaskCount,
    taskCompletionRate: plannedTaskCount ? Math.round(completedTaskCount / plannedTaskCount * 100) : 0,
    currentStreak,
    longestStreak,
    achievements: milestones,
    lastObservedDate: lastDay ? lastDay.date : null,
    unknownCompletedTaskCount: [...completed].filter(id => !validTaskIds.has(id)).length
  };
}

/**
 * Convert only explicitly selected program study tasks into drafts matching
 * ASTER's existing db.studyTasks shape. This helper never writes to storage.
 *
 * The caller must pass confirmed:true after showing the preview and receiving
 * an affirmative user action. Only explicitly selected day numbers are
 * included, preventing accidental insertion of all 66 days at once.
 */
function createApprovedStudyTaskDrafts({
  program,
  confirmed = false,
  dayNumbers = [],
  existingTasks = [],
  createdAt
} = {}) {
  if (confirmed !== true) return { valid: false, reason: 'explicit user confirmation is required' };
  if (!program || program.valid !== true || program.previewOnly !== true ||
      program.durationDays !== 66 || !Array.isArray(program.days) || program.days.length !== 66) {
    return { valid: false, reason: 'program must be a valid 66-day preview' };
  }
  if (!Array.isArray(dayNumbers) || dayNumbers.length < 1 || dayNumbers.length > 14 ||
      dayNumbers.some(day => !Number.isInteger(day) || day < 1 || day > 66) ||
      new Set(dayNumbers).size !== dayNumbers.length) {
    return { valid: false, reason: 'select 1 to 14 unique day numbers from 1 to 66' };
  }
  if (!Array.isArray(existingTasks) || existingTasks.some(task =>
    !task || typeof task !== 'object' || typeof task.id !== 'string')) {
    return { valid: false, reason: 'existingTasks must contain task objects with IDs' };
  }
  if (createdAt !== undefined && (typeof createdAt !== 'string' || createdAt.length > 80)) {
    return { valid: false, reason: 'createdAt must be a string up to 80 characters' };
  }

  const existingIds = new Set(existingTasks.map(task => task.id));
  const selected = new Set(dayNumbers);
  const drafts = [];
  const skipped = [];
  for (const day of program.days) {
    if (!selected.has(day.day)) continue;
    if (!Array.isArray(day.tasks)) return { valid: false, reason: 'program contains malformed tasks' };
    for (const task of day.tasks) {
      if (task.category !== 'study') {
        skipped.push({ taskId: task.id, reason: 'non-study goals need the habit/quest UI, not the study-record planner' });
        continue;
      }
      const id = 'aster-' + task.id;
      if (existingIds.has(id)) {
        skipped.push({ taskId: task.id, reason: 'already imported' });
        continue;
      }
      const title = String(task.title || '').trim();
      const subject = String(task.subject || 'その他').trim();
      const minutes = Number(task.minutes);
      if (!title || title.length > 200 || !subject || subject.length > 80 ||
          !Number.isInteger(minutes) || minutes < 1 || minutes > 1440) {
        return { valid: false, reason: 'program contains a study task incompatible with ASTER studyTasks' };
      }
      drafts.push({
        id,
        date: day.date,
        subject,
        title,
        minutes,
        done: false,
        ...(createdAt ? { createdAt } : {}),
        programDay: day.day,
        programGoalId: task.goalId,
        recommendationSource: 'personal-program-66'
      });
      existingIds.add(id);
    }
  }
  return {
    valid: true,
    confirmed: true,
    previewOnly: true,
    drafts,
    skipped,
    selectedDayNumbers: [...selected].sort((a, b) => a - b),
    requiresCallerPersistence: true
  };
}


/**
 * Create a read-only seven-day UI projection from the 66-day preview.
 * Completion evidence is supplied by the caller; this function never writes
 * tasks, progression, EXP, coins, or quest claims.
 */
function getPersonalProgramWeekView({ program, weekNumber, completedTaskIds = [] } = {}) {
  if (!program || program.valid !== true || program.previewOnly !== true ||
      program.durationDays !== 66 || !Array.isArray(program.days) || program.days.length !== 66) {
    return { valid: false, reason: 'program must be a valid 66-day preview' };
  }
  if (!Number.isInteger(weekNumber) || weekNumber < 1 || weekNumber > 10) {
    return { valid: false, reason: 'weekNumber must be an integer from 1 to 10' };
  }
  if (!Array.isArray(completedTaskIds) ||
      completedTaskIds.some(id => typeof id !== 'string' || !id.trim())) {
    return { valid: false, reason: 'completedTaskIds must be an array of non-empty strings' };
  }
  const completed = new Set(completedTaskIds);
  const knownIds = new Set();
  const sourceDays = program.days.slice((weekNumber - 1) * 7, weekNumber * 7);
  const days = sourceDays.map(day => {
    if (!day || !isIsoDate(day.date) || !Array.isArray(day.tasks)) return null;
    const tasks = day.tasks.map(task => {
      if (!task || typeof task.id !== 'string' || !task.id.trim()) return null;
      knownIds.add(task.id);
      const done = completed.has(task.id);
      return { id: task.id, goalId: task.goalId, title: task.title, category: task.category,
        subject: task.subject || null, plannedMinutes: task.minutes, done,
        status: done ? 'completed' : 'pending' };
    });
    if (tasks.some(task => task === null)) return null;
    const completedCount = tasks.filter(task => task.done).length;
    const qualifies = day.kind === 'active' && tasks.length > 0 &&
      completedCount >= Math.min(2, tasks.length);
    return { day: day.day, date: day.date, weekday: day.weekday, kind: day.kind, tasks,
      plannedMinutes: day.plannedMinutes, completedTaskCount: completedCount,
      taskCount: tasks.length, completed: qualifies,
      progressPercent: tasks.length ? Math.round(completedCount / tasks.length * 100) : 0 };
  });
  if (!days.length || days.some(day => day === null)) {
    return { valid: false, reason: 'program contains malformed or missing week data' };
  }
  const taskCount = days.reduce((sum, day) => sum + day.taskCount, 0);
  const completedTaskCount = days.reduce((sum, day) => sum + day.completedTaskCount, 0);
  return { valid: true, previewOnly: true, weekNumber, firstDate: days[0].date,
    lastDate: days[days.length - 1].date, days,
    summary: {
      activeDays: days.filter(day => day.kind === 'active').length,
      restDays: days.filter(day => day.kind === 'rest').length,
      lightDays: days.filter(day => day.kind === 'light').length,
      completedDays: days.filter(day => day.completed).length,
      taskCount, completedTaskCount,
      completionRate: taskCount ? Math.round(completedTaskCount / taskCount * 100) : 0
    },
    unknownCompletedTaskCount: [...completed].filter(id => !knownIds.has(id)).length };
}




/**
 * Recommend a gentle next-week adjustment from one completed program week.
 * Suggestions are previews only: no schedule, task, EXP, or persistence writes.
 * Rest/light days are excluded from the evidence; at least four scheduled
 * tasks per goal are required before suggesting a change.
 */
function recommendPersonalProgramAdjustments({ program, weekNumber, completedTaskIds = [] } = {}) {
  const week = getPersonalProgramWeekView({ program, weekNumber, completedTaskIds });
  if (!week.valid) return week;

  const byGoal = new Map();
  for (const day of week.days) {
    // Rest and light days are neutral and contribute no negative evidence.
    if (day.kind !== 'active') continue;
    for (const task of day.tasks) {
      if (!task.goalId) continue;
      const row = byGoal.get(task.goalId) || {
        goalId: task.goalId, title: task.title, category: task.category,
        plannedTasks: 0, completedTasks: 0, plannedMinutes: 0
      };
      row.plannedTasks += 1;
      row.completedTasks += task.done ? 1 : 0;
      row.plannedMinutes += task.plannedMinutes;
      byGoal.set(task.goalId, row);
    }
  }

  const recommendations = [...byGoal.values()].map(row => {
    const completionRate = row.plannedTasks
      ? Math.round(row.completedTasks / row.plannedTasks * 100) : 0;
    const averageMinutes = row.plannedTasks
      ? Math.round(row.plannedMinutes / row.plannedTasks) : 0;
    let action = 'maintain';
    let suggestedMinutes = averageMinutes;
    let reason = '今週の記録をもう少し集めてから調整するよ。';

    if (row.plannedTasks < 4) {
      action = 'gather-evidence';
      reason = '予定数が4回未満なので、負担を決めつけず次週も様子を見るよ。';
    } else if (completionRate >= 85) {
      action = 'increase';
      suggestedMinutes = averageMinutes + Math.max(1, Math.min(5, Math.round(averageMinutes * 0.1)));
      reason = '予定の85%以上に取り組めたので、次週は少しだけ上げる案。';
    } else if (completionRate < 40) {
      action = 'reduce';
      suggestedMinutes = Math.max(1, averageMinutes - Math.max(1, Math.min(5, Math.round(averageMinutes * 0.1))));
      reason = '予定の40%未満だったので、次週は続けやすい量に下げる案。';
    }

    return {
      goalId: row.goalId, title: row.title, category: row.category,
      plannedTasks: row.plannedTasks, completedTasks: row.completedTasks,
      completionRate, averageMinutes, action, suggestedMinutes, reason
    };
  });

  return {
    valid: true,
    previewOnly: true,
    requiresUserConfirmation: true,
    weekNumber,
    recommendations,
    note: 'これは提案のみ。予定は自動変更されず、休息日や軽めの日は未達として扱わない。'
  };
}


/**
 * Build a fresh 66-day preview using only explicitly accepted weekly
 * recommendations. The source program and supplied goals are never mutated.
 * This is a preview only; callers must obtain confirmation before persistence.
 */
function buildNextProgramDraft({
  program, goals, weekNumber, completedTaskIds = [], acceptedGoalIds = [],
  dailyCapacityMinutes = 120, restDays = []
} = {}) {
  const review = recommendPersonalProgramAdjustments({ program, weekNumber, completedTaskIds });
  if (!review.valid) return review;
  if (weekNumber >= 10) {
    return { valid: false, reason: 'the 66-day program has no following week' };
  }
  if (!Array.isArray(goals) || !Array.isArray(acceptedGoalIds) ||
      acceptedGoalIds.some(id => typeof id !== 'string' || !id.trim()) ||
      new Set(acceptedGoalIds).size !== acceptedGoalIds.length) {
    return { valid: false, reason: 'goals and unique acceptedGoalIds are required' };
  }

  const recommendationById = new Map(review.recommendations.map(item => [item.goalId, item]));
  const knownGoalIds = new Set(goals.map(goal => goal && goal.id));
  if (acceptedGoalIds.some(id => !knownGoalIds.has(id) || !recommendationById.has(id))) {
    return { valid: false, reason: 'acceptedGoalIds must match goals with a weekly recommendation' };
  }

  const nextStartDate = shiftIsoDate(review.weekNumber === 10
    ? program.endDate : getPersonalProgramWeekView({ program, weekNumber }).lastDate, 1);
  const adjustedGoals = goals.map(goal => {
    if (!acceptedGoalIds.includes(goal.id)) return { ...goal };
    const recommendation = recommendationById.get(goal.id);
    const minutes = recommendation.suggestedMinutes;
    return {
      ...goal,
      minutes,
      maxMinutes: Math.max(minutes, Number.isInteger(goal.maxMinutes) ? goal.maxMinutes : minutes)
    };
  });
  const preview = buildPersonalProgram({
    startDate: nextStartDate, goals: adjustedGoals,
    dailyCapacityMinutes, restDays, durationDays: 66
  });
  if (!preview.valid) return preview;

  return {
    valid: true,
    previewOnly: true,
    requiresUserConfirmation: true,
    sourceWeekNumber: weekNumber,
    startDate: nextStartDate,
    acceptedGoalIds: acceptedGoalIds.slice(),
    unchangedGoalIds: goals.filter(goal => !acceptedGoalIds.includes(goal.id)).map(goal => goal.id),
    program: preview
  };
}

const api = { buildPersonalProgram, summarizePersonalProgramProgress, createApprovedStudyTaskDrafts, getPersonalProgramWeekView, recommendPersonalProgramAdjustments, buildNextProgramDraft, isIsoDate, shiftIsoDate };
if (typeof module === 'object' && module && module.exports) module.exports = api;
if (typeof globalThis !== 'undefined') {
  const aster = globalThis.ASTER || (globalThis.ASTER = {});
  const learning = aster.learning || (aster.learning = {});
  learning.personalProgram = api;
}
