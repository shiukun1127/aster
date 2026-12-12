'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { evaluateLearningOutcome } = require('../src/ai/outcome-evaluation.cjs');

function snapshot(date, minutes, activeDays, subjects = {}) {
  const end = new Date(date + 'T00:00:00.000Z');
  end.setUTCDate(end.getUTCDate() + 6);
  const endDate = end.toISOString().slice(0, 10);
  const subjectMinutes = Object.fromEntries(
    ['国語', '数学', '英語', '日本史', '倫理', '理科基礎', '情報']
      .map(subject => [subject, subjects[subject] || 0])
  );
  return {
    schema_version: 1,
    generated_for_date: endDate,
    privacy: { read_only: true },
    learning: { current_7_days: {
      start_date: date, end_date: endDate,
      total_minutes: minutes, active_days: activeDays,
      subject_minutes: subjectMinutes
    } }
  };
}

test('compares two non-overlapping weeks and reports descriptive changes', () => {
  const result = evaluateLearningOutcome({
    baseline: snapshot('2026-11-01', 600, 4, { 英語: 300, 数学: 300 }),
    followup: snapshot('2026-11-08', 720, 5, { 英語: 360, 数学: 300, 日本史: 60 }),
    feedback: 'helpful'
  });
  assert.equal(result.status, 'evaluated');
  assert.equal(result.metrics.study_minutes.delta, 120);
  assert.equal(result.metrics.active_days.delta, 1);
  assert.equal(result.metrics.subjects_studied.delta, 1);
  assert.equal(result.user_feedback, 'helpful');
  assert.match(result.interpretation, /原因であるとは判定しません/);
  assert.equal(Object.isFrozen(result.metrics), true);
});

test('does not infer causal success from a decline or user feedback', () => {
  const result = evaluateLearningOutcome({
    baseline: snapshot('2026-11-01', 800, 6, { 英語: 400, 数学: 400 }),
    followup: snapshot('2026-11-08', 500, 4, { 英語: 300, 数学: 200 }),
    feedback: 'not_helpful'
  });
  assert.equal(result.metrics.study_minutes.delta, -300);
  assert.equal(result.user_feedback, 'not_helpful');
  assert.match(result.interpretation, /記述的な比較/);
});

test('rejects overlapping, reversed, malformed, or incomparable periods', () => {
  const baseline = snapshot('2026-11-01', 600, 4);
  assert.throws(() => evaluateLearningOutcome({
    baseline, followup: snapshot('2026-11-07', 700, 5)
  }), /must not overlap/);
  assert.throws(() => evaluateLearningOutcome({
    baseline: snapshot('2026-11-08', 700, 5), followup: baseline
  }), /chronological/);
  const malformed = snapshot('2026-11-01', 600, 4);
  malformed.learning.current_7_days.subject_minutes.英語 = -1;
  assert.throws(() => evaluateLearningOutcome({
    baseline: malformed, followup: snapshot('2026-11-08', 700, 5)
  }), /invalid subject aggregates/);
});

test('accepts missing feedback but rejects free-form feedback', () => {
  const result = evaluateLearningOutcome({
    baseline: snapshot('2026-11-01', 600, 4),
    followup: snapshot('2026-11-08', 700, 5)
  });
  assert.equal(result.user_feedback, 'not_collected');
  assert.throws(() => evaluateLearningOutcome({
    baseline: snapshot('2026-11-01', 600, 4),
    followup: snapshot('2026-11-08', 700, 5),
    feedback: 'I had a bad week because...'
  }), /feedback/);
});
