'use strict';

const { summarizePracticeEvidence, validatePracticeEvents } = require('./practice-evidence');

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

function isIsoDate(value) {
  if (typeof value !== 'string' || !ISO_DATE.test(value)) return false;
  const parsed = new Date(value + 'T00:00:00.000Z');
  return Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}

function compareText(a, b) { return a < b ? -1 : a > b ? 1 : 0; }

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
        labels.set(ref.curriculumId + '::' + ref.unitId, ref);
      }
    }

    for (const unit of summary.units) {
      unitCount += 1;
      if (unit.questionCount < minQuestions) {
        insufficientSampleCount += 1;
        continue;
      }
      const ref = labels.get(unit.curriculumId + '::' + unit.unitId);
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

module.exports = { isIsoDate, buildPracticeBasedDailyRecommendations };
