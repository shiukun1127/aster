'use strict';

(function attachDailyRecommendations(root, factory) {
  const evidence = root && root.ASTER && root.ASTER.learning && root.ASTER.learning.practiceEvidence ? root.ASTER.learning.practiceEvidence : (typeof require === 'function' ? require('./practice-evidence') : null);
  const api = factory(evidence);
  if (typeof module === 'object' && module && module.exports) module.exports = api;
  if (root) { const aster = root.ASTER || (root.ASTER = {}); const learning = aster.learning || (aster.learning = {}); learning.dailyRecommendations = api; }
})(typeof globalThis !== 'undefined' ? globalThis : this, function createDailyRecommendationsApi(practiceEvidence) {
  'use strict';
  if (!practiceEvidence) throw new Error('ASTER practice evidence dependency is required');
  const { summarizePracticeEvidence, validatePracticeEvents } = practiceEvidence;


const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

function isIsoDate(value) {
  if (typeof value !== 'string' || !ISO_DATE.test(value)) return false;
  const parsed = new Date(value + 'T00:00:00.000Z');
  return Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}

function compareText(a, b) { return a < b ? -1 : a > b ? 1 : 0; }

/**
 * Build subject-level goal gaps from the existing db.mockTargets + db.bosses
 * shape. These are subject signals only; never attach them as unit mastery.
 */
function buildSubjectGoalSignals(mockTargets, mockResults, today) {
  if (!isIsoDate(today)) return { valid: false, reason: 'today must be a valid ISO date' };
  if (mockTargets !== undefined && (!mockTargets || typeof mockTargets !== 'object' || Array.isArray(mockTargets))) {
    return { valid: false, reason: 'mockTargets must be an object' };
  }
  if (mockResults !== undefined && !Array.isArray(mockResults)) {
    return { valid: false, reason: 'mockResults must be an array' };
  }
  const latest = (Array.isArray(mockResults) ? mockResults : [])
    .filter(result => result && isIsoDate(result.date) && result.date <= today &&
      result.subjectScores && typeof result.subjectScores === 'object' && !Array.isArray(result.subjectScores))
    .sort((a, b) => b.date.localeCompare(a.date))[0];
  const signals = {};
  for (const [subject, rawTarget] of Object.entries(mockTargets || {})) {
    const target = Number(rawTarget);
    if (!subject || !Number.isFinite(target) || target < 1 || target > 100) continue;
    const rawActual = latest ? latest.subjectScores[subject] : undefined;
    const actual = rawActual === null || rawActual === undefined || rawActual === ''
      ? NaN
      : Number(rawActual);
    if (!Number.isFinite(actual) || actual < 0 || actual > 100) {
      signals[subject] = { subject, targetPercent: target, actualPercent: null, gapPoints: null, status: 'missing-result', latestMockDate: latest ? latest.date : null };
      continue;
    }
    const gapPoints = Math.max(0, Math.round(target - actual));
    signals[subject] = {
      subject,
      targetPercent: target,
      actualPercent: actual,
      gapPoints,
      status: gapPoints > 0 ? 'below-target' : 'target-met',
      latestMockDate: latest.date
    };
  }
  return { valid: true, signals, latestMockDate: latest ? latest.date : null };
}

/**
 * Descriptive seven-day workload context. It never changes the user's
 * available-minute budget and never recommends reducing rest or sleep.
 */
function summarizeRecentWorkload(records, plannedTasks, today) {
  if (!isIsoDate(today)) return { valid: false, reason: 'today must be a valid ISO date' };
  if (records !== undefined && !Array.isArray(records)) return { valid: false, reason: 'records must be an array' };
  if (plannedTasks !== undefined && !Array.isArray(plannedTasks)) return { valid: false, reason: 'plannedTasks must be an array' };
  const cutoff = shiftIsoDate(today, -6);
  const recentRecords = (records || []).filter(row => row && isIsoDate(row.date) &&
    row.date >= cutoff && row.date <= today && Number.isFinite(row.minutes) && row.minutes >= 0);
  const recentTasks = (plannedTasks || []).filter(task => task && isIsoDate(task.date) &&
    task.date >= cutoff && task.date <= today && Number.isFinite(task.minutes) && task.minutes >= 0);
  const actualMinutes = recentRecords.reduce((sum, row) => sum + row.minutes, 0);
  const plannedMinutes = recentTasks.reduce((sum, task) => sum + task.minutes, 0);
  return {
    valid: true,
    windowStart: cutoff,
    windowEnd: today,
    actualMinutes,
    plannedMinutes,
    studiedDays: new Set(recentRecords.filter(row => row.minutes > 0).map(row => row.date)).size,
    recordCount: recentRecords.length,
    plannedTaskCount: recentTasks.length,
    completedTaskCount: recentTasks.filter(task => task.done === true).length,
    differenceMinutes: actualMinutes - plannedMinutes
  };
}

function shiftIsoDate(date, days) {
  const value = new Date(date + 'T00:00:00.000Z');
  value.setUTCDate(value.getUTCDate() + days);
  return value.toISOString().slice(0, 10);
}

/**
 * Create explainable, unit-linked recommendations from explicit practice
 * outcomes. This is an evidence adapter for the existing daily-plan engine:
 * it does not create tasks, write data, or calculate mastery.
 *
 * Only explicit per-unit breakdowns are eligible. Subject-level results,
 * unlinked sessions, and multi-unit sessions without a breakdown are never
 * assigned to individual units.
 */
function buildPracticeBasedDailyRecommendations(events, {
  today,
  lookbackDays = 14,
  minQuestions = 10,
  accuracyThreshold = 0.7,
  maxCandidates = 5
} = {}) {
  if (!isIsoDate(today)) {
    return { valid: false, reason: 'today must be a valid ISO date' };
  }
  if (!Number.isInteger(lookbackDays) || lookbackDays < 1 || lookbackDays > 90) {
    return { valid: false, reason: 'lookbackDays must be an integer from 1 to 90' };
  }
  if (!Number.isInteger(minQuestions) || minQuestions < 1 || minQuestions > 100000) {
    return { valid: false, reason: 'minQuestions must be a positive integer' };
  }
  if (typeof accuracyThreshold !== 'number' || !Number.isFinite(accuracyThreshold) ||
      accuracyThreshold < 0 || accuracyThreshold > 1) {
    return { valid: false, reason: 'accuracyThreshold must be between 0 and 1' };
  }
  if (!Number.isInteger(maxCandidates) || maxCandidates < 1 || maxCandidates > 20) {
    return { valid: false, reason: 'maxCandidates must be an integer from 1 to 20' };
  }

  const validation = validatePracticeEvents(events);
  if (!validation.valid) return validation;

  const cutoff = shiftIsoDate(today, -(lookbackDays - 1));
  const recent = validation.value.filter(event => event.date >= cutoff && event.date <= today);
  const subjects = [...new Set(recent.map(event => event.subject))];
  const candidates = [];
  let unitCount = 0;
  let insufficientSampleCount = 0;
  let aboveThresholdCount = 0;
  let missingUnitLabelCount = 0;

  for (const subject of subjects) {
    const subjectEvents = recent.filter(event => event.subject === subject);
    const summary = summarizePracticeEvidence(subjectEvents);
    if (!summary.valid) return summary;

    const labels = new Map();
    for (const event of subjectEvents) {
      for (const ref of event.curriculumRefs) {
        labels.set(JSON.stringify([ref.curriculumId, ref.unitId]), ref);
      }
    }

    for (const unit of summary.units) {
      unitCount += 1;
      if (unit.questionCount < minQuestions) {
        insufficientSampleCount += 1;
        continue;
      }
      const ref = labels.get(JSON.stringify([unit.curriculumId, unit.unitId]));
      if (!ref || typeof ref.unitName !== 'string' || !ref.unitName.trim()) {
        missingUnitLabelCount += 1;
        continue;
      }
      if (unit.accuracy > accuracyThreshold) {
        aboveThresholdCount += 1;
        continue;
      }

      const percent = Math.round(unit.accuracy * 100);
      const courseLabel = typeof ref.curriculumName === 'string' && ref.curriculumName.trim()
        ? ref.curriculumName.trim() + '：'
        : '';
      candidates.push({
        subject,
        title: courseLabel + ref.unitName.trim() + 'の演習',
        score: Math.round((1 - unit.accuracy) * 1000),
        reasons: [
          '直近' + lookbackDays + '日・' + unit.sessionCount + '回の単元別演習で正答率' +
            percent + '%（' + unit.correctCount + '/' + unit.questionCount + '問）',
          '最終記録 ' + unit.latestDate + ' · 明示された単元別結果に基づく提案'
        ],
        curriculumRefs: [{
          curriculumId: unit.curriculumId,
          unitId: unit.unitId,
          ...(ref.curriculumName === undefined ? {} : { curriculumName: ref.curriculumName }),
          unitName: ref.unitName
        }],
        evidence: {
          type: 'practice-accuracy',
          accuracy: unit.accuracy,
          questionCount: unit.questionCount,
          correctCount: unit.correctCount,
          sessionCount: unit.sessionCount,
          latestDate: unit.latestDate,
          lookbackDays,
          threshold: accuracyThreshold
        }
      });
    }
  }

  candidates.sort((a, b) =>
    a.evidence.accuracy - b.evidence.accuracy ||
    b.evidence.questionCount - a.evidence.questionCount ||
    b.evidence.latestDate.localeCompare(a.evidence.latestDate) ||
    compareText(a.subject, b.subject) ||
    compareText(a.title, b.title)
  );

  const unlinkedSessionCount = recent.filter(event => event.curriculumRefs.length === 0).length;
  const linkedSessionsWithoutUnitBreakdownCount = recent.filter(event =>
    event.curriculumRefs.length > 0 && event.unitBreakdown === undefined
  ).length;
  const multiUnitWithoutBreakdownCount = recent.filter(event =>
    event.curriculumRefs.length > 1 && event.unitBreakdown === undefined
  ).length;

  return {
    valid: true,
    candidates: candidates.slice(0, maxCandidates),
    diagnostics: {
      cutoff,
      today,
      recentSessionCount: recent.length,
      unitCount,
      insufficientSampleCount,
      aboveThresholdCount,
      missingUnitLabelCount,
      unlinkedSessionCount,
      linkedSessionsWithoutUnitBreakdownCount,
      multiUnitWithoutBreakdownCount
    }
  };
}

/**
 * Turn currently due review items into proposals, without treating a
 * self-reported completion as proof of mastery. The review event/history
 * remains the source of completion; this helper only reads the active due date.
 * Existing unfinished tasks with the same subject/title suppress duplicates.
 */
function buildDueReviewRecommendations(reviews, {
  today,
  existingTasks = [],
  maxCandidates = 10
} = {}) {
  if (!isIsoDate(today)) return { valid: false, reason: 'today must be a valid ISO date' };
  if (!Array.isArray(reviews)) return { valid: false, reason: 'reviews must be an array' };
  if (!Array.isArray(existingTasks)) return { valid: false, reason: 'existingTasks must be an array' };
  if (!Number.isInteger(maxCandidates) || maxCandidates < 1 || maxCandidates > 50) {
    return { valid: false, reason: 'maxCandidates must be an integer from 1 to 50' };
  }

  const planned = new Set(existingTasks
    .filter(task => task && task.done !== true && task.date === today &&
      typeof task.subject === 'string' && typeof task.title === 'string')
    .map(task => JSON.stringify([task.subject, task.title.trim()])));

  const candidates = [];
  let invalidReviewCount = 0;
  let futureReviewCount = 0;
  let duplicateTaskCount = 0;
  let completedReviewCount = 0;
  const seenIds = new Set();

  for (const review of reviews) {
    if (!review || typeof review !== 'object' || Array.isArray(review) ||
        typeof review.id !== 'string' || !review.id ||
        typeof review.subject !== 'string' || !review.subject ||
        typeof review.title !== 'string' || !review.title.trim() ||
        !isIsoDate(review.dueDate)) {
      invalidReviewCount += 1;
      continue;
    }
    if (seenIds.has(review.id)) {
      invalidReviewCount += 1;
      continue;
    }
    seenIds.add(review.id);
    if (review.completed === true) {
      completedReviewCount += 1;
      continue;
    }
    if (review.dueDate > today) {
      futureReviewCount += 1;
      continue;
    }

    const title = review.title.trim();
    const key = JSON.stringify([review.subject, title]);
    if (planned.has(key)) {
      duplicateTaskCount += 1;
      continue;
    }

    const daysOverdue = Math.max(0, Math.round(
      (Date.parse(today + 'T00:00:00.000Z') - Date.parse(review.dueDate + 'T00:00:00.000Z')) /
      86400000
    ));
    candidates.push({
      subject: review.subject,
      title,
      score: 1000 + Math.min(daysOverdue, 365),
      reasons: [
        daysOverdue > 0
          ? '復習期限を' + daysOverdue + '日過ぎている'
          : '今日が復習予定日',
        '復習項目の予定日に基づく提案。理解度や習熟度を判定したものではない'
      ],
      reviewId: review.id,
      evidence: {
        type: 'due-review',
        dueDate: review.dueDate,
        daysOverdue
      }
    });
  }

  candidates.sort((a, b) =>
    b.score - a.score ||
    (a.evidence.dueDate < b.evidence.dueDate ? -1 : a.evidence.dueDate > b.evidence.dueDate ? 1 : 0) ||
    (a.subject < b.subject ? -1 : a.subject > b.subject ? 1 : 0) ||
    (a.title < b.title ? -1 : a.title > b.title ? 1 : 0)
  );

  return {
    valid: true,
    candidates: candidates.slice(0, maxCandidates),
    diagnostics: {
      invalidReviewCount,
      futureReviewCount,
      duplicateTaskCount,
      completedReviewCount
    }
  };
}

/**
 * Compose evidence candidates and delegate all scheduling decisions to the
 * existing planner. The planner is injected so this module stays independent
 * from the legacy browser bundle and cannot silently fork its budget rules.
 */
function buildEvidenceBasedDailyPlan({
  practiceEvents,
  reviews,
  existingTasks = [],
  today,
  availableMinutes,
  planBuilder,
  practiceOptions = {},
  reviewOptions = {},
  maxDueReviewCandidates = 2,
  mockTargets,
  mockResults,
  studyRecords = []
} = {}) {
  if (typeof planBuilder !== 'function') {
    return { valid: false, reason: 'planBuilder must be a function' };
  }
  if (!Array.isArray(existingTasks)) {
    return { valid: false, reason: 'existingTasks must be an array' };
  }
  if (!Number.isInteger(maxDueReviewCandidates) || maxDueReviewCandidates < 0 || maxDueReviewCandidates > 3) {
    return { valid: false, reason: 'maxDueReviewCandidates must be an integer from 0 to 3' };
  }

  if (!Array.isArray(studyRecords)) return { valid: false, reason: 'studyRecords must be an array' };
  const goalResult = buildSubjectGoalSignals(mockTargets, mockResults, today);
  if (!goalResult.valid) return goalResult;
  const workload = summarizeRecentWorkload(studyRecords, existingTasks, today);

  const practice = buildPracticeBasedDailyRecommendations(practiceEvents, {
    ...practiceOptions,
    today
  });
  if (!practice.valid) return { valid: false, source: 'practice', reason: practice.reason };

  const dueReviews = buildDueReviewRecommendations(reviews, {
    ...reviewOptions,
    today,
    existingTasks
  });
  if (!dueReviews.valid) return { valid: false, source: 'reviews', reason: dueReviews.reason };

  // Keep due-review work from consuming the whole daily plan. The legacy
  // planner allows at most three focus tasks; reserve at least one slot for
  // practice-based evidence whenever such a candidate exists.
  const goalAdjustedPractice = practice.candidates.map(candidate => {
    const goal = goalResult.signals[candidate.subject];
    if (!goal || goal.status !== 'below-target') return candidate;
    const gapBonus = Math.min(100, goal.gapPoints * 2);
    return {
      ...candidate,
      score: Math.min(1000, Math.round(candidate.score + gapBonus)),
      reasons: [...candidate.reasons.slice(0, 1), '最新模試は目標まで' + goal.gapPoints + 'pt（科目単位の参考情報）'],
      evidence: { ...candidate.evidence, subjectGoal: { ...goal, appliedBonus: gapBonus } }
    };
  }).sort((a, b) => {
    // The legacy planner uses a stable descending score sort. If the capped
    // subject-goal bonus creates an exact tie, preserve its intended influence
    // with a subject-gap tie-break before handing candidates to that planner.
    const scoreDifference = b.score - a.score;
    if (scoreDifference !== 0) return scoreDifference;
    const aGap = a.evidence && a.evidence.subjectGoal ? a.evidence.subjectGoal.gapPoints : 0;
    const bGap = b.evidence && b.evidence.subjectGoal ? b.evidence.subjectGoal.gapPoints : 0;
    return bGap - aGap;
  });
  const selectedDueReviews = dueReviews.candidates.slice(0, maxDueReviewCandidates);
  const candidates = [
    ...selectedDueReviews.map(candidate => ({
      ...candidate,
      source: 'due-review'
    })),
    ...goalAdjustedPractice.map(candidate => ({
      ...candidate,
      source: 'practice'
    }))
  ];

  let plan;
  try {
    plan = planBuilder(candidates, existingTasks, availableMinutes, today);
  } catch (error) {
    return { valid: false, reason: 'planBuilder failed' };
  }
  if (!plan || !Array.isArray(plan.tasks)) {
    return { valid: false, reason: 'planBuilder returned an invalid plan' };
  }

  // Match the legacy planner's exact normalization: trim subject/title,
  // truncate title to 80 characters, and compare titles case-insensitively.
  // It clamps scores to 0..1000 and uses a stable descending score sort.
  const plannerKey = (subject, title) =>
    JSON.stringify([String(subject || '').trim(), String(title || '').trim().slice(0, 80).toLocaleLowerCase()]);
  const rankedCandidates = candidates.map((candidate, index) => ({
    candidate,
    index,
    score: Number.isFinite(Number(candidate.score))
      ? Math.max(0, Math.min(1000, Number(candidate.score)))
      : 0
  })).sort((a, b) => b.score - a.score || a.index - b.index);
  const candidateByKey = new Map();
  for (const row of rankedCandidates) {
    const key = plannerKey(row.candidate.subject, row.candidate.title);
    // The first candidate in planner order is the one that can survive the
    // planner's duplicate-key suppression. Keep that candidate's evidence.
    if (!candidateByKey.has(key)) candidateByKey.set(key, row.candidate);
  }
  const tasks = plan.tasks.map(task => {
    const candidate = task && typeof task.subject === 'string' && typeof task.title === 'string'
      ? candidateByKey.get(plannerKey(task.subject, task.title))
      : undefined;
    if (!candidate) return { ...task };
    return {
      ...task,
      recommendationSource: candidate.source,
      evidence: candidate.evidence,
      ...(candidate.curriculumRefs ? { curriculumRefs: candidate.curriculumRefs } : {}),
      ...(candidate.reviewId ? { reviewId: candidate.reviewId } : {})
    };
  });

  return {
    valid: true,
    tasks,
    plan: { ...plan, tasks },
    diagnostics: {
      practice: practice.diagnostics,
      reviews: dueReviews.diagnostics,
      subjectGoals: goalResult.signals,
      workload,
      candidateCount: candidates.length,
      dueReviewCandidateCount: selectedDueReviews.length,
      deferredDueReviewCount: Math.max(0, dueReviews.candidates.length - selectedDueReviews.length),
      plannedCandidateCount: tasks.length
    }
  };
}

  return { isIsoDate, buildSubjectGoalSignals, summarizeRecentWorkload, buildPracticeBasedDailyRecommendations, buildDueReviewRecommendations, buildEvidenceBasedDailyPlan };
});
