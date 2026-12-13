'use strict';

const SUBJECTS = Object.freeze(['国語', '数学', '英語', '日本史', '倫理', '理科基礎', '情報']);
const AGENT_CONTEXTS = Object.freeze(['ANALYST', 'PLANNER', 'TUTOR', 'GAME_MASTER', 'ARCHIVIST']);
const MAX_RECORDS = 20000;
const MAX_TASKS = 2000;
const MAX_REVIEWS = 5000;
const MAX_MISTAKES = 5000;
const MAX_CURRICULA = 200;
const DANGEROUS_KEYS = new Set(['__proto__', 'prototype', 'constructor']);

function isPlainObject(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const prototype = Object.getPrototypeOf(value);
  if (prototype === null) return true;
  // Accept plain objects created in another realm (for example, an iframe or VM),
  // while rejecting class instances and custom prototype chains.
  return Object.getPrototypeOf(prototype) === null &&
    Object.prototype.hasOwnProperty.call(prototype, 'constructor') &&
    prototype.constructor && prototype.constructor.name === 'Object';
}

function hasSafeKeys(value) {
  return isPlainObject(value) && Object.keys(value).every(key => !DANGEROUS_KEYS.has(key));
}

function isValidDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(value + 'T00:00:00.000Z');
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

function shiftDate(value, amount) {
  const date = new Date(value + 'T00:00:00.000Z');
  date.setUTCDate(date.getUTCDate() + amount);
  return date.toISOString().slice(0, 10);
}

function freezeDeep(value) {
  if (value && typeof value === 'object' && !Object.isFrozen(value)) {
    for (const child of Object.values(value)) freezeDeep(child);
    Object.freeze(value);
  }
  return value;
}

function assertArray(value, name, max) {
  if (!Array.isArray(value) || value.length > max) {
    throw new TypeError(name + ' must be an array with at most ' + max + ' entries');
  }
}

function normalizeRecords(records) {
  assertArray(records, 'records', MAX_RECORDS);
  const ids = new Set();
  return records.map((record, index) => {
    if (!hasSafeKeys(record)) throw new TypeError('records[' + index + '] must be a plain object');
    if (record.id !== undefined) {
      if (typeof record.id !== 'string' || !/^[A-Za-z0-9_-]{1,80}$/.test(record.id) || ids.has(record.id)) {
        throw new TypeError('records[' + index + '] has an invalid or duplicate id');
      }
      ids.add(record.id);
    }
    if (!isValidDate(record.date)) throw new TypeError('records[' + index + '] has an invalid date');
    if (!SUBJECTS.includes(record.subject)) throw new TypeError('records[' + index + '] has an unknown subject');
    if (!Number.isInteger(Number(record.minutes)) || Number(record.minutes) < 1 || Number(record.minutes) > 1440) {
      throw new TypeError('records[' + index + '] has invalid minutes');
    }
    if (record.difficulty !== undefined && !['easy', 'normal', 'hard'].includes(record.difficulty)) {
      throw new TypeError('records[' + index + '] has invalid difficulty');
    }
    return {
      date: record.date,
      subject: record.subject,
      minutes: Number(record.minutes),
      difficulty: record.difficulty || 'normal'
    };
  });
}

function normalizeTasks(tasks) {
  if (tasks === undefined) return [];
  assertArray(tasks, 'studyTasks', MAX_TASKS);
  return tasks.map((task, index) => {
    if (!hasSafeKeys(task) || !isValidDate(task.date) ||
        !SUBJECTS.includes(task.subject) ||
        !Number.isInteger(Number(task.minutes)) || Number(task.minutes) < 5 || Number(task.minutes) > 600 ||
        typeof task.done !== 'boolean') {
      throw new TypeError('studyTasks[' + index + '] is invalid');
    }
    return { date: task.date, subject: task.subject, minutes: Number(task.minutes), done: task.done };
  });
}

function normalizeDatedStatusRows(rows, name, max) {
  if (rows === undefined) return [];
  assertArray(rows, name, max);
  return rows.map((row, index) => {
    if (!hasSafeKeys(row) || !isValidDate(row.dueDate) || typeof row.completed !== 'boolean') {
      throw new TypeError(name + '[' + index + '] is invalid');
    }
    return { dueDate: row.dueDate, completed: row.completed };
  });
}

function normalizeCurricula(curricula) {
  if (curricula === undefined) return [];
  assertArray(curricula, 'curricula', MAX_CURRICULA);
  return curricula.map((course, index) => {
    if (!hasSafeKeys(course) || !SUBJECTS.includes(course.subject) || !Array.isArray(course.units) || course.units.length > 100) {
      throw new TypeError('curricula[' + index + '] is invalid');
    }
    const units = course.units.map((unit, unitIndex) => {
      if (!hasSafeKeys(unit) || typeof unit.done !== 'boolean') {
        throw new TypeError('curricula[' + index + '].units[' + unitIndex + '] is invalid');
      }
      return { done: unit.done };
    });
    return { subject: course.subject, units };
  });
}

function normalizeClaims(claimed) {
  if (claimed === undefined) return { exp: 0, coins: 0, count: 0 };
  if (!hasSafeKeys(claimed) || Object.keys(claimed).length > 5000) throw new TypeError('claimed must be a bounded plain object');
  let exp = 0;
  let coins = 0;
  for (const [key, reward] of Object.entries(claimed)) {
    if (!/^[A-Za-z0-9:_-]{1,120}$/.test(key) || !hasSafeKeys(reward)) throw new TypeError('claimed contains an invalid reward');
    if (reward.exp !== undefined && (!Number.isFinite(Number(reward.exp)) || Number(reward.exp) < 0 || Number(reward.exp) > 100000)) {
      throw new TypeError('claimed contains invalid experience');
    }
    if (reward.coins !== undefined && (!Number.isFinite(Number(reward.coins)) || Number(reward.coins) < 0 || Number(reward.coins) > 100000)) {
      throw new TypeError('claimed contains invalid coins');
    }
    exp += Number(reward.exp) || 0;
    coins += Number(reward.coins) || 0;
  }
  return { exp, coins, count: Object.keys(claimed).length };
}

function normalizeBosses(bosses) {
  assertArray(bosses, 'bosses', 1000);
  return bosses.map((boss, index) => {
    if (!hasSafeKeys(boss) || !isValidDate(boss.date) ||
        !Number.isFinite(Number(boss.score)) || !Number.isFinite(Number(boss.full)) ||
        Number(boss.score) < 0 || Number(boss.full) <= 0 || Number(boss.score) > Number(boss.full)) {
      throw new TypeError('bosses[' + index + '] is invalid');
    }
    const subjectScores = {};
    if (boss.subjectScores !== undefined) {
      if (!hasSafeKeys(boss.subjectScores)) throw new TypeError('bosses[' + index + '] has invalid subject scores');
      for (const [subject, score] of Object.entries(boss.subjectScores)) {
        if (!SUBJECTS.includes(subject) || !Number.isFinite(Number(score)) || Number(score) < 0 || Number(score) > 100) {
          throw new TypeError('bosses[' + index + '] has invalid subject score');
        }
        subjectScores[subject] = Number(score);
      }
    }
    return {
      date: boss.date,
      score: Number(boss.score),
      full: Number(boss.full),
      subject_scores: subjectScores
    };
  });
}

function streakStats(records, today) {
  const days = [...new Set(records.map(record => record.date))].sort();
  const set = new Set(days);
  let current = 0;
  let cursor = set.has(today) ? today : shiftDate(today, -1);
  while (set.has(cursor)) {
    current += 1;
    cursor = shiftDate(cursor, -1);
  }
  let best = 0;
  let run = 0;
  let previous = null;
  for (const day of days) {
    run = previous !== null && shiftDate(previous, 1) === day ? run + 1 : 1;
    best = Math.max(best, run);
    previous = day;
  }
  return { current, best };
}

function levelStats(totalExp) {
  let remaining = totalExp;
  let level = 1;
  let nextLevelExp = 100;
  while (remaining >= nextLevelExp && level < 10000) {
    remaining -= nextLevelExp;
    level += 1;
    nextLevelExp = 100 + (level - 1) * 25;
  }
  return { level, current_level_exp: remaining, next_level_exp: nextLevelExp };
}

function buildReadOnlySnapshot(database, options = {}) {
  if (!hasSafeKeys(database)) throw new TypeError('database must be a plain object');
  const today = options.today;
  if (!isValidDate(today)) throw new TypeError('today must be a real YYYY-MM-DD date');

  const records = normalizeRecords(database.records);
  const tasks = normalizeTasks(database.studyTasks);
  const reviews = normalizeDatedStatusRows(database.reviews, 'reviews', MAX_REVIEWS);
  const mistakes = normalizeDatedStatusRows(database.mistakes, 'mistakes', MAX_MISTAKES);
  const curricula = normalizeCurricula(database.curricula);
  const claims = normalizeClaims(database.claimed);
  const bosses = normalizeBosses(database.bosses === undefined ? [] : database.bosses);

  const startCurrent = shiftDate(today, -6);
  const startPrevious = shiftDate(today, -13);
  const endPrevious = shiftDate(today, -7);
  const currentRecords = records.filter(record => record.date >= startCurrent && record.date <= today);
  const previousRecords = records.filter(record => record.date >= startPrevious && record.date <= endPrevious);
  const sumMinutes = rows => rows.reduce((sum, row) => sum + row.minutes, 0);
  const subjectMinutes = Object.fromEntries(SUBJECTS.map(subject => [
    subject,
    sumMinutes(currentRecords.filter(record => record.subject === subject))
  ]));
  const dailyMinutes = Array.from({ length: 7 }, (_, index) => {
    const date = shiftDate(startCurrent, index);
    const rows = currentRecords.filter(record => record.date === date);
    return { date, minutes: sumMinutes(rows), records: rows.length };
  });

  const totalMinutes = sumMinutes(records);
  const totalExp = records.reduce((sum, record) =>
    sum + Math.round(record.minutes * (record.difficulty === 'hard' ? 1.5 : record.difficulty === 'easy' ? 0.9 : 1)), 0
  ) + claims.exp;
  const streak = streakStats(records, today);
  const level = levelStats(totalExp);

  const dailyRecords = records.filter(record => record.date === today);
  const dailySubjects = new Set(dailyRecords.map(record => record.subject));
  const dailyTotal = sumMinutes(dailyRecords);
  const dailyQuestProgress = [
    { id: 'first', completed: dailyRecords.length >= 1, current: dailyRecords.length, target: 1, exp: 20, coins: 5 },
    { id: 'study120', completed: dailyTotal >= 120, current: dailyTotal, target: 120, exp: 35, coins: 10 },
    { id: 'word', completed: dailySubjects.has('英語'), current: dailySubjects.has('英語') ? 1 : 0, target: 1, exp: 20, coins: 5 },
    { id: 'history', completed: dailySubjects.has('日本史'), current: dailySubjects.has('日本史') ? 1 : 0, target: 1, exp: 20, coins: 5 },
    { id: 'challenger', completed: dailyRecords.some(record => record.difficulty === 'hard'), current: dailyRecords.filter(record => record.difficulty === 'hard').length, target: 1, exp: 30, coins: 8 },
    { id: 'full', completed: dailySubjects.size >= 3, current: dailySubjects.size, target: 3, exp: 40, coins: 12 }
  ].map(quest => ({
    ...quest,
    claimed: Boolean(database.claimed && database.claimed[today + ':' + quest.id])
  }));

  const weekStart = shiftDate(today, -((new Date(today + 'T00:00:00.000Z').getUTCDay() + 6) % 7));
  const weeklyRecords = records.filter(record => record.date >= weekStart && record.date <= today);
  const weeklyMinutes = sumMinutes(weeklyRecords);
  const weeklyDays = new Set(weeklyRecords.map(record => record.date)).size;
  const weeklySubjects = new Set(weeklyRecords.map(record => record.subject));
  const weeklyHistoryMinutes = sumMinutes(weeklyRecords.filter(record => record.subject === '日本史'));
  const weeklyMathMinutes = sumMinutes(weeklyRecords.filter(record => record.subject === '数学'));
  const weeklyQuestProgress = [
    { id: 'weekly0', name: '週間35時間', current: weeklyMinutes, target: 2100, completed: weeklyMinutes >= 2100, exp: 100, coins: 30 },
    { id: 'weekly1', name: 'FIVE 日連続', current: weeklyDays, target: 5, completed: weeklyDays >= 5, exp: 80, coins: 25 },
    { id: 'weekly2', name: '全科目制覇', current: weeklySubjects.size, target: 7, completed: weeklySubjects.size >= 7, exp: 100, coins: 40 },
    { id: 'weekly3', name: '日本史の探究 5H', current: weeklyHistoryMinutes, target: 300, completed: weeklyHistoryMinutes >= 300, exp: 80, coins: 25 },
    { id: 'weekly4', name: '数学6時間', current: weeklyMathMinutes, target: 360, completed: weeklyMathMinutes >= 360, exp: 80, coins: 25 }
  ].map(quest => ({
    ...quest,
    claimed: Boolean(database.claimed && database.claimed[weekStart + ':' + quest.id])
  }));

  const weeklyEventPool = [
    { id: 'weekly-event-0', name: '星屑の探索者', current: weeklyMinutes, target: 300, unit: '分', exp: 100, coins: 40 },
    { id: 'weekly-event-1', name: '七つの知恵を巡る旅', current: weeklySubjects.size, target: 4, unit: '科目', exp: 120, coins: 45 },
    { id: 'weekly-event-2', name: '旅する冒険者', current: weeklyDays, target: 5, unit: '日', exp: 110, coins: 40 }
  ];
  const weekNumber = Math.floor(new Date(weekStart + 'T12:00:00.000Z').getTime() / 604800000);
  const weeklyEvent = weeklyEventPool[((weekNumber % weeklyEventPool.length) + weeklyEventPool.length) % weeklyEventPool.length];
  const weeklyEventProgress = {
    ...weeklyEvent,
    completed: weeklyEvent.current >= weeklyEvent.target,
    claimed: Boolean(database.claimed && database.claimed[weekStart + ':weekly-event'])
  };

  const dailyEventPool = [
    { id: 'daily-event-0', name: '小さな灯火', current: dailyRecords.length, target: 1, unit: '件' },
    { id: 'daily-event-1', name: '知識のかけら', current: dailySubjects.size, target: 2, unit: '科目' },
    { id: 'daily-event-2', name: '集中の刻', current: dailyTotal, target: 90, unit: '分' }
  ];
  const dayNumber = Math.floor(new Date(today + 'T12:00:00.000Z').getTime() / 86400000);
  const dailyEvent = dailyEventPool[((dayNumber % dailyEventPool.length) + dailyEventPool.length) % dailyEventPool.length];
  const dailyEventProgress = {
    ...dailyEvent,
    completed: dailyEvent.current >= dailyEvent.target,
    claimed: Boolean(database.claimed && database.claimed[today + ':daily-event']),
    exp: 25,
    coins: 8
  };

  const upcomingTasks = tasks.filter(task => task.date >= today && task.date <= shiftDate(today, 6));
  const upcomingReviews = reviews.filter(review => !review.completed && review.dueDate <= shiftDate(today, 6));
  const activeMistakes = mistakes.filter(mistake => !mistake.completed && mistake.dueDate <= shiftDate(today, 6));
  const curriculumProgress = curricula.map(course => {
    const completed = course.units.filter(unit => unit.done).length;
    return { subject: course.subject, completed_units: completed, total_units: course.units.length };
  });

  const latestBoss = bosses.slice().sort((a, b) => b.date.localeCompare(a.date))[0] || null;
  const snapshot = {
    schema_version: 1,
    generated_for_date: today,
    privacy: {
      source: 'ASTER local study database',
      read_only: true,
      raw_record_text_included: false,
      daily_report_text_included: false,
      identifiers_included: false
    },
    learning: {
      total_minutes: totalMinutes,
      total_record_count: records.length,
      current_7_days: {
        start_date: startCurrent,
        end_date: today,
        total_minutes: sumMinutes(currentRecords),
        active_days: new Set(currentRecords.map(record => record.date)).size,
        record_count: currentRecords.length,
        subject_minutes: subjectMinutes,
        daily_minutes: dailyMinutes
      },
      previous_7_days: {
        start_date: startPrevious,
        end_date: endPrevious,
        total_minutes: sumMinutes(previousRecords),
        active_days: new Set(previousRecords.map(record => record.date)).size,
        record_count: previousRecords.length
      },
      streak
    },
    game: {
      total_experience: totalExp,
      level,
      claimed_reward_count: claims.count,
      claimed_reward_coins_total: claims.coins,
      daily_quests: dailyQuestProgress,
      weekly_quests: weeklyQuestProgress,
      daily_event: dailyEventProgress,
      weekly_event: weeklyEventProgress
    },
    planning: {
      upcoming_7_day_task_count: upcomingTasks.length,
      upcoming_7_day_task_minutes: sumMinutes(upcomingTasks),
      upcoming_7_day_completed_task_count: upcomingTasks.filter(task => task.done).length,
      upcoming_7_day_reviews_due: upcomingReviews.length,
      overdue_reviews: upcomingReviews.filter(review => review.dueDate < today).length,
      active_mistakes_due: activeMistakes.length,
      curriculum_progress: curriculumProgress
    },
    latest_mock_exam: latestBoss ? {
      date: latestBoss.date,
      score: latestBoss.score,
      full_score: latestBoss.full,
      percentage: Math.round(latestBoss.score / latestBoss.full * 1000) / 10,
      subject_scores: latestBoss.subject_scores
    } : null
  };

  return freezeDeep(snapshot);
}

function selectAgentContext(snapshot, agent) {
  if (!isPlainObject(snapshot) || snapshot.schema_version !== 1 ||
      !isPlainObject(snapshot.learning) || !isPlainObject(snapshot.learning.current_7_days) ||
      !isPlainObject(snapshot.learning.previous_7_days) || !isPlainObject(snapshot.learning.streak) ||
      !isPlainObject(snapshot.game) || !isPlainObject(snapshot.planning) ||
      !isPlainObject(snapshot.privacy) || snapshot.privacy.read_only !== true) {
    throw new TypeError('a valid ASTER read-only snapshot is required');
  }
  if (!AGENT_CONTEXTS.includes(agent)) throw new TypeError('unknown AI agent');
  const copy = value => JSON.parse(JSON.stringify(value));
  const base = { schema_version: 1, generated_for_date: snapshot.generated_for_date };
  const current7 = snapshot.learning.current_7_days;
  const previous7 = snapshot.learning.previous_7_days;
  let context;
  switch (agent) {
    case 'ANALYST':
      context = {
        ...base,
        learning: {
          total_minutes: snapshot.learning.total_minutes,
          total_record_count: snapshot.learning.total_record_count,
          current_7_days: copy(current7),
          previous_7_days: copy(previous7),
          streak: copy(snapshot.learning.streak)
        },
        latest_mock_exam: snapshot.latest_mock_exam === null ? null : copy(snapshot.latest_mock_exam)
      };
      break;
    case 'PLANNER':
      context = {
        ...base,
        learning: {
          current_7_days: {
            start_date: current7.start_date, end_date: current7.end_date,
            total_minutes: current7.total_minutes,
            subject_minutes: copy(current7.subject_minutes),
            daily_minutes: copy(current7.daily_minutes)
          }
        },
        planning: copy(snapshot.planning)
      };
      break;
    case 'TUTOR':
      context = {
        ...base,
        learning: { current_7_days: { subject_minutes: copy(current7.subject_minutes) } },
        curriculum_progress: copy(snapshot.planning.curriculum_progress)
      };
      break;
    case 'GAME_MASTER':
      context = {
        ...base,
        learning: {
          current_7_days: {
            start_date: current7.start_date, end_date: current7.end_date,
            total_minutes: current7.total_minutes,
            subject_minutes: copy(current7.subject_minutes),
            active_days: current7.active_days
          }
        },
        game: copy(snapshot.game)
      };
      break;
    case 'ARCHIVIST':
      context = {
        ...base,
        learning: {
          current_7_days: {
            start_date: current7.start_date, end_date: current7.end_date,
            active_days: current7.active_days,
            subject_minutes: copy(current7.subject_minutes)
          },
          streak: copy(snapshot.learning.streak)
        }
      };
      break;
  }
  return freezeDeep(context);
}

const ASTERReadModel = Object.freeze({ SUBJECTS, AGENT_CONTEXTS, buildReadOnlySnapshot, isValidDate, selectAgentContext });
if (typeof module !== 'undefined' && module.exports) module.exports = ASTERReadModel;
if (typeof globalThis !== 'undefined') Object.defineProperty(globalThis, 'ASTERReadModel', { value: ASTERReadModel, configurable: true });
