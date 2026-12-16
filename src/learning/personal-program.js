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

const api = { buildPersonalProgram, isIsoDate, shiftIsoDate };
if (typeof module === 'object' && module && module.exports) module.exports = api;
if (typeof globalThis !== 'undefined') {
  const aster = globalThis.ASTER || (globalThis.ASTER = {});
  const learning = aster.learning || (aster.learning = {});
  learning.personalProgram = api;
}
