'use strict';

const SUBJECTS = Object.freeze(['国語', '数学', '英語', '日本史', '倫理', '理科基礎', '情報']);
const FEEDBACK = new Set(['helpful', 'not_helpful', 'unsure']);

function validDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(value + 'T00:00:00.000Z');
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

function daysBetween(earlier, later) {
  return Math.round((Date.parse(later + 'T00:00:00.000Z') - Date.parse(earlier + 'T00:00:00.000Z')) / 86400000);
}

function validateSnapshot(snapshot, name) {
  if (!snapshot || typeof snapshot !== 'object' || Array.isArray(snapshot) ||
      snapshot.schema_version !== 1 || !validDate(snapshot.generated_for_date) ||
      !snapshot.privacy || snapshot.privacy.read_only !== true ||
      !snapshot.learning || !snapshot.learning.current_7_days) {
    throw new TypeError(name + ' must be a valid read-only ASTER snapshot');
  }
  const period = snapshot.learning.current_7_days;
  if (!validDate(period.start_date) || !validDate(period.end_date) ||
      daysBetween(period.start_date, period.end_date) !== 6 ||
      !Number.isFinite(period.total_minutes) || period.total_minutes < 0 ||
      period.end_date !== snapshot.generated_for_date ||
      !Number.isInteger(period.active_days) || period.active_days < 0 || period.active_days > 7 ||
      !period.subject_minutes || typeof period.subject_minutes !== 'object') {
    throw new TypeError(name + ' has invalid seven-day learning aggregates');
  }
  let subjectTotal = 0;
  for (const subject of SUBJECTS) {
    const value = period.subject_minutes[subject];
    if (!Number.isFinite(value) || value < 0) throw new TypeError(name + ' has invalid subject aggregates');
    subjectTotal += value;
  }
  if (subjectTotal > period.total_minutes) {
    throw new TypeError(name + ' subject aggregates cannot exceed total study minutes');
  }
}

function evaluateLearningOutcome(input = {}) {
  validateSnapshot(input.baseline, 'baseline');
  validateSnapshot(input.followup, 'followup');

  const baseline = input.baseline.learning.current_7_days;
  const followup = input.followup.learning.current_7_days;
  if (daysBetween(baseline.end_date, followup.start_date) < 1) {
    throw new RangeError('baseline and follow-up windows must not overlap and must be chronological');
  }
  if (input.feedback !== undefined && !FEEDBACK.has(input.feedback)) {
    throw new TypeError('feedback must be helpful, not_helpful, or unsure');
  }

  const baselineSubjects = SUBJECTS.filter(subject => baseline.subject_minutes[subject] > 0).length;
  const followupSubjects = SUBJECTS.filter(subject => followup.subject_minutes[subject] > 0).length;
  const deltaMinutes = followup.total_minutes - baseline.total_minutes;
  const deltaActiveDays = followup.active_days - baseline.active_days;
  const deltaSubjectCoverage = followupSubjects - baselineSubjects;

  return Object.freeze({
    schema_version: 1,
    status: 'evaluated',
    comparison: Object.freeze({
      baseline: Object.freeze({ start_date: baseline.start_date, end_date: baseline.end_date }),
      followup: Object.freeze({ start_date: followup.start_date, end_date: followup.end_date })
    }),
    metrics: Object.freeze({
      study_minutes: Object.freeze({
        baseline: baseline.total_minutes,
        followup: followup.total_minutes,
        delta: deltaMinutes
      }),
      active_days: Object.freeze({
        baseline: baseline.active_days,
        followup: followup.active_days,
        delta: deltaActiveDays
      }),
      subjects_studied: Object.freeze({
        baseline: baselineSubjects,
        followup: followupSubjects,
        delta: deltaSubjectCoverage
      })
    }),
    user_feedback: input.feedback || 'not_collected',
    interpretation: '期間間の変化を示す記述的な比較です。AI提案が変化の原因であるとは判定しません。',
    limitations: Object.freeze([
      '学習時間や科目数の増加だけでは、理解度や得点の向上を証明できません。',
      '試験結果は同一条件・同一尺度の比較データがないため、この評価には含めていません。',
      '期間中の学校行事、体調、予定などの影響は調整していません。'
    ])
  });
}

module.exports = { evaluateLearningOutcome, SUBJECTS };
