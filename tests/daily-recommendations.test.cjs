const test = require('node:test');
const assert = require('node:assert/strict');
const { buildPracticeBasedDailyRecommendations, buildDueReviewRecommendations, buildEvidenceBasedDailyPlan, buildSubjectGoalSignals, summarizeRecentWorkload } = require('../src/learning/daily-recommendations');

const today = '2026-12-13';

function event({
  id = 'practice-1',
  date = today,
  subject = '英語',
  curriculumId = 'book-a',
  unitId = 'unit-1',
  curriculumName = '英語長文',
  unitName = '関係詞',
  questionCount = 10,
  correctCount = 5,
  unitBreakdown = true
} = {}) {
  const row = { curriculumId, unitId };
  const ref = { ...row, curriculumName, unitName };
  return {
    id, date, occurredAt: date + 'T09:15:30.000Z', subject, questionCount, correctCount, retryCount: 1, hintCount: 0,
    curriculumRefs: [ref],
    ...(unitBreakdown ? { unitBreakdown: [{ ...row, questionCount, correctCount }] } : {})
  };
}

test('proposes due reviews with clear date evidence and overdue priority', () => {
  const result = buildDueReviewRecommendations([
    { id: 'due', subject: '英語', title: '英単語', dueDate: today, completed: false },
    { id: 'late', subject: '数学', title: '微分', dueDate: '2026-12-10', completed: false },
    { id: 'future', subject: '国語', title: '古文', dueDate: '2026-12-14', completed: false },
    { id: 'done', subject: '日本史', title: '近世', dueDate: today, completed: true }
  ], { today });
  assert.equal(result.valid, true);
  assert.deepEqual(result.candidates.map(row => row.reviewId), ['late', 'due']);
  assert.equal(result.candidates[0].evidence.daysOverdue, 3);
  assert.match(result.candidates[0].reasons[1], /習熟度を判定したものではない/);
  assert.equal(result.diagnostics.futureReviewCount, 1);
  assert.equal(result.diagnostics.completedReviewCount, 1);
});

test('suppresses duplicate active tasks but does not confuse completed tasks with review completion', () => {
  const reviews = [
    { id: 'r1', subject: '英語', title: '英単語', dueDate: today, completed: false },
    { id: 'r2', subject: '数学', title: '微分', dueDate: today, completed: false }
  ];
  const result = buildDueReviewRecommendations(reviews, {
    today,
    existingTasks: [
      { subject: '英語', title: '英単語', date: today, done: false },
      { subject: '数学', title: '微分', date: today, done: true }
    ]
  });
  assert.deepEqual(result.candidates.map(row => row.reviewId), ['r2']);
  assert.equal(result.diagnostics.duplicateTaskCount, 1);
});

test('rejects malformed review input and never mutates source arrays', () => {
  const reviews = [
    { id: 'bad', subject: '英語', title: '単語', dueDate: '2026-02-30', completed: false },
    { id: 'ok', subject: '数学', title: '数列', dueDate: today, completed: false }
  ];
  const before = JSON.stringify(reviews);
  const result = buildDueReviewRecommendations(reviews, { today });
  assert.equal(result.valid, true);
  assert.equal(result.diagnostics.invalidReviewCount, 1);
  assert.equal(JSON.stringify(reviews), before);
  assert.equal(buildDueReviewRecommendations({}, { today }).valid, false);
});

test('candidate attribution preserves canonical subjects and separator-bearing titles', () => {
  // ASTER subjects are a closed canonical set; separators may appear in titles,
  // but non-canonical subjects must never be accepted as evidence.
  const review = { id: 'review-key', subject: '英語', title: 'B|Cの演習', dueDate: today, completed: false };
  const practice = event({ id: 'practice-key', subject: '数学', curriculumName: '', unitName: 'C' });
  const result = buildEvidenceBasedDailyPlan({
    practiceEvents: [practice],
    reviews: [review],
    existingTasks: [],
    today,
    availableMinutes: 60,
    planBuilder: candidates => ({
      tasks: candidates.map(candidate => ({
        subject: candidate.subject, title: candidate.title, minutes: 25
      }))
    })
  });
  assert.equal(result.valid, true);
  assert.equal(result.tasks.length, 2);
  assert.equal(result.tasks[0].recommendationSource, 'due-review');
  assert.equal(result.tasks[1].recommendationSource, 'practice');
  assert.equal(result.tasks[0].reviewId, 'review-key');
  assert.equal(result.tasks[1].evidence.type, 'practice-accuracy');
});

test('empty evidence produces no recommendation without inventing tasks', () => {
  const result = buildPracticeBasedDailyRecommendations([], { today });
  assert.equal(result.valid, true);
  assert.deepEqual(result.candidates, []);
  assert.equal(result.diagnostics.recentSessionCount, 0);
});

test('creates a unit-specific recommendation from sufficient explicit practice evidence', () => {
  const result = buildPracticeBasedDailyRecommendations([event()], { today });
  assert.equal(result.valid, true);
  assert.equal(result.candidates.length, 1);
  const candidate = result.candidates[0];
  assert.equal(candidate.subject, '英語');
  assert.equal(candidate.title, '英語長文：関係詞の演習');
  assert.equal(candidate.score, 500);
  assert.deepEqual(candidate.curriculumRefs, [{
    curriculumId: 'book-a', unitId: 'unit-1',
    curriculumName: '英語長文', unitName: '関係詞'
  }]);
  assert.equal(candidate.evidence.questionCount, 10);
  assert.match(candidate.reasons[0], /5\/10問/);
});

test('uses explicit per-unit breakdowns for multi-unit sessions without spreading scores', () => {
  const multi = {
    id: 'multi-explicit',
    date: today,
    occurredAt: today + 'T09:15:30.000Z',
    subject: '数学',
    questionCount: 10,
    correctCount: 6,
    retryCount: 2,
    hintCount: 1,
    curriculumRefs: [
      { curriculumId: 'math-book', unitId: 'calculus', curriculumName: '数学II', unitName: '微分' },
      { curriculumId: 'math-book', unitId: 'sequence', curriculumName: '数学B', unitName: '数列' }
    ],
    unitBreakdown: [
      { curriculumId: 'math-book', unitId: 'calculus', questionCount: 5, correctCount: 1 },
      { curriculumId: 'math-book', unitId: 'sequence', questionCount: 5, correctCount: 5 }
    ]
  };
  const result = buildPracticeBasedDailyRecommendations([multi], { today, minQuestions: 5 });
  assert.equal(result.valid, true);
  assert.equal(result.candidates.length, 1);
  assert.equal(result.candidates[0].title, '数学II：微分の演習');
  assert.equal(result.candidates[0].evidence.accuracy, 0.2);
  assert.equal(result.candidates[0].evidence.questionCount, 5);
});

test('does not infer unit accuracy from unlinked or multi-unit sessions without breakdowns', () => {
  const unlinked = {
    ...event({ id: 'unlinked' }),
    curriculumRefs: [],
    unitBreakdown: undefined
  };
  const linkedWithoutBreakdown = { ...event({ id: 'linked-no-breakdown' }), unitBreakdown: undefined };
  const multi = {
    ...event({ id: 'multi' }),
    curriculumRefs: [
      { curriculumId: 'book-a', unitId: 'unit-1', unitName: '関係詞' },
      { curriculumId: 'book-a', unitId: 'unit-2', unitName: '仮定法' }
    ],
    unitBreakdown: undefined
  };
  const result = buildPracticeBasedDailyRecommendations([unlinked, linkedWithoutBreakdown, multi], { today });
  assert.equal(result.candidates.length, 0);
  assert.equal(result.diagnostics.unlinkedSessionCount, 1);
  assert.equal(result.diagnostics.linkedSessionsWithoutUnitBreakdownCount, 2);
  assert.equal(result.diagnostics.multiUnitWithoutBreakdownCount, 1);
});

test('does not recommend a unit without an explicit display label', () => {
  const result = buildPracticeBasedDailyRecommendations([
    (() => { const row = event(); delete row.curriculumRefs[0].unitName; return row; })()
  ], { today });
  assert.equal(result.candidates.length, 0);
  assert.equal(result.diagnostics.missingUnitLabelCount, 1);
});

test('enforces minimum sample size and configurable accuracy threshold', () => {
  const tooFew = event({ id: 'few', questionCount: 9, correctCount: 2 });
  const strong = event({ id: 'strong', curriculumId: 'book-b', unitId: 'unit-2', unitName: '仮定法', correctCount: 9 });
  const result = buildPracticeBasedDailyRecommendations([tooFew, strong], {
    today, minQuestions: 10, accuracyThreshold: 0.7
  });
  assert.equal(result.candidates.length, 0);
  assert.equal(result.diagnostics.insufficientSampleCount, 1);
  assert.equal(result.diagnostics.aboveThresholdCount, 1);
});

test('uses an inclusive recent window and excludes future and old sessions', () => {
  const result = buildPracticeBasedDailyRecommendations([
    event({ id: 'cutoff', date: '2026-11-30' }),
    event({ id: 'old', date: '2026-11-29' }),
    event({ id: 'future', date: '2026-12-14' })
  ], { today });
  assert.equal(result.candidates.length, 1);
  assert.equal(result.candidates[0].evidence.questionCount, 10);
  assert.equal(result.diagnostics.recentSessionCount, 1);
});

test('aggregates multiple sessions and keeps subjects separate for the same unit identity', () => {
  const result = buildPracticeBasedDailyRecommendations([
    event({ id: 'en-1', subject: '英語', correctCount: 6 }),
    event({ id: 'en-2', subject: '英語', correctCount: 4 }),
    event({ id: 'ja-1', subject: '国語', correctCount: 1 })
  ], { today, minQuestions: 10 });
  assert.equal(result.candidates.length, 2);
  assert.deepEqual(
    result.candidates.map(row => row.subject),
    ['国語', '英語']
  );
  assert.equal(result.candidates[0].evidence.accuracy, 0.1);
  assert.equal(result.candidates[1].evidence.accuracy, 0.5);
  assert.equal(result.candidates[1].evidence.questionCount, 20);
});

test('rejects invalid options and malformed or duplicate events', () => {
  assert.equal(buildPracticeBasedDailyRecommendations([], { today: '2026-02-30' }).valid, false);
  assert.equal(buildPracticeBasedDailyRecommendations([], { today, lookbackDays: 0 }).valid, false);
  assert.equal(buildPracticeBasedDailyRecommendations([], { today, accuracyThreshold: 1.2 }).valid, false);
  const invalid = event({ questionCount: 10, correctCount: 11 });
  assert.equal(buildPracticeBasedDailyRecommendations([invalid], { today }).valid, false);
  assert.equal(
    buildPracticeBasedDailyRecommendations([event(), event()], { today }).reason,
    'duplicate practice event id'
  );
});

test('recommendation generation is read-only and bounded', () => {
  const input = [event({ id: 'a', correctCount: 1 }), event({
    id: 'b', curriculumId: 'book-b', unitId: 'unit-2', unitName: '仮定法', correctCount: 2
  })];
  const before = JSON.stringify(input);
  const result = buildPracticeBasedDailyRecommendations(input, { today, maxCandidates: 1 });
  assert.equal(JSON.stringify(input), before);
  assert.equal(result.candidates.length, 1);
});


test('delegates scheduling to the existing planner and preserves source evidence', () => {
  const practice = event({ id: 'practice-low', correctCount: 2 });
  const reviews = [
    { id: 'review-late', subject: '国語', title: '古文助動詞', dueDate: '2026-12-10', completed: false }
  ];
  const existingTasks = [{ id: 'existing', subject: '英語', title: '英単語', date: today, minutes: 25, done: false }];
  const before = JSON.stringify({ practice, reviews, existingTasks });
  let received;
  const result = buildEvidenceBasedDailyPlan({
    practiceEvents: [practice],
    reviews,
    existingTasks,
    today,
    availableMinutes: 50,
    planBuilder(candidates, tasks, minutes, date) {
      received = { candidates, tasks, minutes, date };
      return {
        tasks: candidates.slice(0, 2).map(candidate => ({
          subject: candidate.subject,
          title: candidate.title,
          minutes: 25,
          priorityScore: candidate.score,
          reason: candidate.reasons.join(' ／ ')
        })),
        plannedMinutes: 50,
        remainingMinutes: 0,
        reason: 'ready',
        recommendedBreakMinutes: 5
      };
    }
  });
  assert.equal(result.valid, true);
  assert.equal(received.minutes, 50);
  assert.equal(received.date, today);
  assert.equal(received.tasks, existingTasks);
  assert.deepEqual(received.candidates.map(candidate => candidate.source), ['due-review', 'practice']);
  assert.equal(result.tasks[0].recommendationSource, 'due-review');
  assert.equal(result.tasks[0].reviewId, 'review-late');
  assert.equal(result.tasks[1].recommendationSource, 'practice');
  assert.equal(result.tasks[1].curriculumRefs[0].unitId, 'unit-1');
  assert.equal(result.diagnostics.candidateCount, 2);
  assert.equal(JSON.stringify({ practice, reviews, existingTasks }), before);
});

test('passes zero-minute rest days unchanged to the planner and creates no tasks', () => {
  let receivedMinutes;
  const result = buildEvidenceBasedDailyPlan({
    practiceEvents: [],
    reviews: [],
    today,
    availableMinutes: 0,
    planBuilder(candidates, existingTasks, minutes) {
      receivedMinutes = minutes;
      assert.deepEqual(candidates, []);
      return { tasks: [], plannedMinutes: 0, remainingMinutes: 0, reason: 'rest', recommendedBreakMinutes: 0 };
    }
  });
  assert.equal(result.valid, true);
  assert.equal(receivedMinutes, 0);
  assert.deepEqual(result.tasks, []);
  assert.equal(result.plan.reason, 'rest');
});

test('does not invent a fallback planner or accept an invalid planner result', () => {
  assert.equal(buildEvidenceBasedDailyPlan({ today, practiceEvents: [], reviews: [] }).valid, false);
  const result = buildEvidenceBasedDailyPlan({
    today,
    practiceEvents: [],
    reviews: [],
    planBuilder: () => ({ tasks: 'not-an-array' })
  });
  assert.equal(result.valid, false);
});


test('attaches evidence from the candidate actually selected by planner tie ordering', () => {
  const reviewTitle = '英語長文：関係詞の演習';
  const result = buildEvidenceBasedDailyPlan({
    practiceEvents: [event({ id: 'practice-collision', correctCount: 5 })],
    reviews: [{ id: 'review-collision', subject: '英語', title: reviewTitle, dueDate: today, completed: false }],
    today,
    availableMinutes: 25,
    planBuilder(candidates) {
      const selected = candidates.slice().sort((a, b) => b.score - a.score)[0];
      return {
        tasks: [{ subject: selected.subject, title: selected.title, minutes: 25, priorityScore: selected.score, reason: selected.reasons.join(' ／ ') }]
      };
    }
  });
  assert.equal(result.valid, true);
  assert.equal(result.tasks.length, 1);
  assert.equal(result.tasks[0].recommendationSource, 'due-review');
  assert.equal(result.tasks[0].reviewId, 'review-collision');
});

function actualBuildDailyPlanDraft(priorities, existingTasks, availableMinutes, today) {
  const budget = Number(availableMinutes);
  if (!Number.isInteger(budget) || budget < 0 || budget > 600) return { tasks: [], plannedMinutes: 0, remainingMinutes: 0, reason: 'invalid-budget', recommendedBreakMinutes: 0 };
  if (budget === 0) return { tasks: [], plannedMinutes: 0, remainingMinutes: 0, reason: 'rest', recommendedBreakMinutes: 0 };
  const existing = (Array.isArray(existingTasks) ? existingTasks : []).filter(t => t && t.date === today && !t.done);
  const alreadyPlanned = existing.reduce((sum, t) => sum + (Number.isInteger(Number(t.minutes)) && Number(t.minutes) > 0 && Number(t.minutes) <= 600 ? Number(t.minutes) : 0), 0);
  let remaining = Math.max(0, budget - alreadyPlanned), plannedMinutes = 0;
  const existingKeys = new Set(existing.map(t => String(t.subject || '') + '|' + String(t.title || '').trim().toLocaleLowerCase()));
  const candidates = (Array.isArray(priorities) ? priorities : []).map((item, index) => ({
    item, index, score: item && Number.isFinite(Number(item.score)) ? Math.max(0, Math.min(1000, Number(item.score))) : 0
  })).sort((a, b) => b.score - a.score || a.index - b.index);
  const tasks = [];
  for (const candidate of candidates) {
    if (tasks.length >= 3 || remaining < 15) break;
    const item = candidate.item;
    if (!item || typeof item.subject !== 'string' || !item.subject.trim() || typeof item.title !== 'string' || !item.title.trim()) continue;
    const subject = item.subject.trim(), title = item.title.trim().slice(0, 80), key = subject + '|' + title.toLocaleLowerCase();
    if (existingKeys.has(key)) continue;
    const minutes = Math.min(25, remaining);
    if (minutes < 15) break;
    const reasons = Array.isArray(item.reasons) ? item.reasons.filter(x => typeof x === 'string' && x.trim()).slice(0, 2) : [];
    tasks.push({ subject, title, minutes, priorityScore: candidate.score, reason: reasons.join(' ／ ') });
    existingKeys.add(key);
    plannedMinutes += minutes;
    remaining -= minutes;
  }
  return { tasks, plannedMinutes, alreadyPlanned, remainingMinutes: remaining, reason: tasks.length ? 'ready' : alreadyPlanned >= budget ? 'budget-used' : 'no-eligible-priorities', recommendedBreakMinutes: Math.max(0, tasks.length - 1) * 5 };
}

test('attaches evidence after the actual legacy planner normalizes and truncates task keys', () => {
  const longTitle = '英語長文：' + '関係詞'.repeat(35) + 'の演習';
  const result = buildEvidenceBasedDailyPlan({
    practiceEvents: [event({ id: 'actual-planner-map', unitName: '関係詞'.repeat(30) })],
    reviews: [{ id: 'same-key-low', subject: '英語', title: longTitle, dueDate: today, completed: false }],
    today,
    availableMinutes: 25,
    planBuilder: actualBuildDailyPlanDraft
  });
  assert.equal(result.valid, true);
  assert.equal(result.tasks.length, 1);
  assert.equal(result.tasks[0].title.length, 80);
  // Both candidates normalize to the same planner key. The review is first
  // after score clamping (1000), so its review evidence must be retained.
  assert.equal(result.tasks[0].recommendationSource, 'due-review');
  assert.equal(result.tasks[0].reviewId, 'same-key-low');
});

test('maps evidence when the actual planner trims the subject and clamps review priority', () => {
  const result = buildEvidenceBasedDailyPlan({
    practiceEvents: [],
    reviews: [{ id: 'trimmed-subject', subject: '  英語  ', title: '英単語', dueDate: '2026-12-10', completed: false }],
    today,
    availableMinutes: 25,
    planBuilder: actualBuildDailyPlanDraft
  });
  assert.equal(result.valid, true);
  assert.equal(result.tasks[0].subject, '英語');
  assert.equal(result.tasks[0].recommendationSource, 'due-review');
  assert.equal(result.tasks[0].reviewId, 'trimmed-subject');
});

test('caps due-review candidates so practice evidence is not crowded out of a three-task plan', () => {
  const reviews = [1, 2, 3, 4].map(index => ({
    id: 'due-' + index,
    subject: '日本史',
    title: '復習' + index,
    dueDate: '2026-12-10',
    completed: false
  }));
  const result = buildEvidenceBasedDailyPlan({
    practiceEvents: [event({ id: 'practice-slot', subject: '英語', correctCount: 1 })],
    reviews,
    today,
    availableMinutes: 75,
    planBuilder: actualBuildDailyPlanDraft
  });
  assert.equal(result.valid, true);
  assert.equal(result.tasks.length, 3);
  assert.equal(result.tasks.filter(task => task.recommendationSource === 'due-review').length, 2);
  assert.equal(result.tasks.filter(task => task.recommendationSource === 'practice').length, 1);
  assert.equal(result.diagnostics.deferredDueReviewCount, 2);
});

test('allows due-review recommendations to be disabled and validates the cap', () => {
  const reviews = [{ id: 'due-disabled', subject: '英語', title: '単語', dueDate: today, completed: false }];
  const disabled = buildEvidenceBasedDailyPlan({
    practiceEvents: [], reviews, today, availableMinutes: 25,
    maxDueReviewCandidates: 0,
    planBuilder: actualBuildDailyPlanDraft
  });
  assert.equal(disabled.valid, true);
  assert.equal(disabled.tasks.length, 0);
  assert.equal(disabled.diagnostics.deferredDueReviewCount, 1);
  assert.equal(buildEvidenceBasedDailyPlan({
    practiceEvents: [], reviews, today, availableMinutes: 25,
    maxDueReviewCandidates: 4,
    planBuilder: actualBuildDailyPlanDraft
  }).valid, false);
});

test('builds subject-only mock goal gaps from the latest non-future mock result', () => {
  const result = buildSubjectGoalSignals(
    { 英語: 80, 数学: 70, 国語: 75, 不正: 120 },
    [
      { date: '2026-12-12', subjectScores: { 英語: 60, 数学: 72 } },
      { date: '2026-12-14', subjectScores: { 英語: 10, 数学: 10 } },
      { date: '2026-12-10', subjectScores: { 英語: 65, 数学: 68 } }
    ],
    today
  );
  assert.equal(result.valid, true);
  assert.equal(result.latestMockDate, '2026-12-12');
  assert.equal(result.signals.英語.gapPoints, 20);
  assert.equal(result.signals.数学.status, 'target-met');
  assert.equal(result.signals.国語.status, 'missing-result');
  assert.equal(result.signals.不正, undefined);
});

test('summarizes recent actual workload separately from planned workload without changing either', () => {
  const records = [
    { date: today, minutes: 90, subject: '英語' },
    { date: '2026-12-10', minutes: 60, subject: '数学' },
    { date: '2026-12-05', minutes: 200, subject: '日本史' },
    { date: '2026-12-14', minutes: 200, subject: '国語' }
  ];
  const tasks = [
    { date: today, minutes: 50, done: true },
    { date: '2026-12-11', minutes: 40, done: false },
    { date: '2026-12-05', minutes: 100, done: false }
  ];
  const before = JSON.stringify({ records, tasks });
  const result = summarizeRecentWorkload(records, tasks, today);
  assert.equal(result.actualMinutes, 150);
  assert.equal(result.plannedMinutes, 90);
  assert.equal(result.studiedDays, 2);
  assert.equal(result.completedTaskCount, 1);
  assert.equal(result.differenceMinutes, 60);
  assert.equal(JSON.stringify({ records, tasks }), before);
});

test('adds a modest subject goal signal to practice priority without assigning mock scores to units', () => {
  const result = buildEvidenceBasedDailyPlan({
    practiceEvents: [event({ id: 'goal-gap-practice', subject: '英語', correctCount: 5 })],
    reviews: [],
    today,
    availableMinutes: 25,
    mockTargets: { 英語: 80 },
    mockResults: [{ date: today, subjectScores: { 英語: 60 } }],
    studyRecords: [{ date: today, minutes: 120, subject: '英語' }],
    planBuilder: actualBuildDailyPlanDraft
  });
  assert.equal(result.valid, true);
  const task = result.tasks[0];
  assert.equal(task.recommendationSource, 'practice');
  assert.equal(task.evidence.subjectGoal.gapPoints, 20);
  assert.equal(task.evidence.subjectGoal.appliedBonus, 40);
  assert.equal(task.curriculumRefs[0].unitId, 'unit-1');
  assert.equal(result.diagnostics.workload.actualMinutes, 120);
  assert.equal(result.diagnostics.subjectGoals.英語.actualPercent, 60);
});

test('unit recommendation label lookup keeps separator-containing IDs distinct', () => {
  const refs = [
    { curriculumId: 'book::part', unitId: 'chapter', curriculumName: 'Book A', unitName: 'Chapter A' },
    { curriculumId: 'book', unitId: 'part::chapter', curriculumName: 'Book B', unitName: 'Chapter B' }
  ];
  const result = buildPracticeBasedDailyRecommendations([
    {
      id: 'pair-a', date: today, occurredAt: today + 'T09:15:30.000Z', subject: '英語', questionCount: 10, correctCount: 5,
      retryCount: 0, hintCount: 0, curriculumRefs: [refs[0]],
      unitBreakdown: [{ curriculumId: refs[0].curriculumId, unitId: refs[0].unitId, questionCount: 10, correctCount: 5 }]
    },
    {
      id: 'pair-b', date: today, occurredAt: today + 'T09:15:30.000Z', subject: '英語', questionCount: 10, correctCount: 4,
      retryCount: 0, hintCount: 0, curriculumRefs: [refs[1]],
      unitBreakdown: [{ curriculumId: refs[1].curriculumId, unitId: refs[1].unitId, questionCount: 10, correctCount: 4 }]
    }
  ], { today, minQuestions: 1 });
  assert.equal(result.valid, true);
  assert.equal(result.candidates.length, 2);
  assert.deepEqual(result.candidates.map(row => row.curriculumRefs[0].unitName).sort(), ['Chapter A', 'Chapter B']);
});

test('does not change the available-minute budget based on recent workload', () => {
  let passedBudget;
  const result = buildEvidenceBasedDailyPlan({
    practiceEvents: [],
    reviews: [],
    today,
    availableMinutes: 25,
    studyRecords: [{ date: today, minutes: 500, subject: '英語' }],
    planBuilder(candidates, tasks, budget) {
      passedBudget = budget;
      return actualBuildDailyPlanDraft(candidates, tasks, budget, today);
    }
  });
  assert.equal(result.valid, true);
  assert.equal(passedBudget, 25);
  assert.equal(result.diagnostics.workload.actualMinutes, 500);
});

test('rejects malformed goal and workload containers instead of guessing', () => {
  assert.equal(buildSubjectGoalSignals([], [], today).valid, false);
  assert.equal(summarizeRecentWorkload({}, [], today).valid, false);
  assert.equal(buildEvidenceBasedDailyPlan({
    practiceEvents: [], reviews: [], today, availableMinutes: 25,
    mockTargets: [], planBuilder: actualBuildDailyPlanDraft
  }).valid, false);
});

test('subject goal gaps can modestly reorder practice priorities without becoming unit scores', () => {
  const result = buildEvidenceBasedDailyPlan({
    practiceEvents: [
      event({ id: 'english-practice', subject: '英語', curriculumId: 'english-book', unitId: 'english-unit', correctCount: 6 }),
      event({ id: 'math-practice', subject: '数学', curriculumId: 'math-book', unitId: 'math-unit', correctCount: 5 })
    ],
    reviews: [],
    today,
    availableMinutes: 50,
    mockTargets: { 英語: 80, 数学: 60 },
    mockResults: [{ date: today, subjectScores: { 英語: 20, 数学: 60 } }],
    planBuilder: actualBuildDailyPlanDraft
  });
  assert.equal(result.valid, true);
  assert.equal(result.tasks[0].subject, '英語');
  assert.equal(result.tasks[0].evidence.subjectGoal.gapPoints, 60);
  assert.equal(result.tasks[0].evidence.accuracy, 0.6);
  assert.equal(result.tasks[0].curriculumRefs[0].unitId, 'english-unit');
  assert.equal(result.tasks[1].subject, '数学');
  assert.equal(result.tasks[1].evidence.subjectGoal, undefined);
});

test('does not interpret null or empty mock scores as zero-percent results', () => {
  const result = buildSubjectGoalSignals(
    { 英語: 80, 数学: 70 },
    [{ date: today, subjectScores: { 英語: null, 数学: '' } }],
    today
  );
  assert.equal(result.signals.英語.status, 'missing-result');
  assert.equal(result.signals.数学.status, 'missing-result');
});


test('reduces priority for a unit whose recent accuracy has improved', () => {
  const improved = [
    event({ id: 'improved-old-1', date: '2026-12-01', correctCount: 2 }),
    event({ id: 'improved-old-2', date: '2026-12-03', correctCount: 2 }),
    event({ id: 'improved-new-1', date: '2026-12-10', correctCount: 8 }),
    event({ id: 'improved-new-2', date: '2026-12-12', correctCount: 8 })
  ];
  const stable = [
    event({ id: 'stable-old', curriculumId: 'book-b', unitId: 'stable', unitName: '安定単元', date: '2026-12-03', correctCount: 4 }),
    event({ id: 'stable-new', curriculumId: 'book-b', unitId: 'stable', unitName: '安定単元', date: '2026-12-12', correctCount: 4 })
  ];
  const result = buildPracticeBasedDailyRecommendations([...improved, ...stable], {
    today, lookbackDays: 14, minQuestions: 10, accuracyThreshold: 0.7
  });
  assert.equal(result.valid, true);
  const improvedCandidate = result.candidates.find(row => row.curriculumRefs[0].unitId === 'unit-1');
  const stableCandidate = result.candidates.find(row => row.curriculumRefs[0].unitId === 'stable');
  assert.ok(improvedCandidate);
  assert.ok(stableCandidate);
  assert.ok(Math.abs(improvedCandidate.evidence.improvement - 0.6) < 1e-9);
  assert.ok(improvedCandidate.score < stableCandidate.score);
  assert.match(improvedCandidate.reasons.join(' '), /改善/);
});

test('surfaces a newly observed weak unit without requiring a previous recommendation', () => {
  const result = buildPracticeBasedDailyRecommendations([
    event({ id: 'new-weak-unit', curriculumId: 'new-book', unitId: 'new-unit', unitName: '新出単元', correctCount: 3 })
  ], { today, minQuestions: 10, accuracyThreshold: 0.7 });
  assert.equal(result.valid, true);
  assert.equal(result.candidates.length, 1);
  assert.equal(result.candidates[0].curriculumRefs[0].unitId, 'new-unit');
});

test('suppresses a recently planned unit until newer explicit practice evidence exists', () => {
  const firstEvent = event({ id: 'cooldown-before', date: '2026-12-12', correctCount: 3 });
  const recentTask = {
    id: 'recent-unit-task',
    date: '2026-12-12',
    subject: '英語',
    title: '英語長文：関係詞の演習',
    minutes: 25,
    done: true,
    createdAt: '2026-12-12T08:00:00.000Z',
    completedAt: '2026-12-12T10:00:00.000Z',
    curriculumRefs: [{ curriculumId: 'book-a', unitId: 'unit-1' }]
  };
  const build = practiceEvents => buildEvidenceBasedDailyPlan({
    practiceEvents,
    reviews: [],
    existingTasks: [recentTask],
    today,
    availableMinutes: 25,
    planBuilder: candidates => ({
      tasks: candidates.map(candidate => ({
        subject: candidate.subject, title: candidate.title, minutes: 25
      }))
    })
  });
  const held = build([firstEvent]);
  assert.equal(held.valid, true);
  assert.deepEqual(held.tasks, []);
  assert.equal(held.diagnostics.recentlyPlannedPracticeCount, 1);

  const newEvent = event({ id: 'cooldown-after', date: today, correctCount: 3 });
  const refreshed = build([firstEvent, newEvent]);
  assert.equal(refreshed.valid, true);
  assert.equal(refreshed.tasks.length, 1);
  assert.equal(refreshed.tasks[0].recommendationSource, 'practice');
});


test('keeps completed units suppressed beyond three days until newer explicit evidence, while unfinished tasks use a three-day cooldown', () => {
  const oldCompletedTask = {
    id: 'old-completed-unit-task',
    date: '2026-12-08',
    subject: '英語',
    title: '英語長文：関係詞の演習',
    minutes: 25,
    done: true,
    createdAt: '2026-12-08T08:00:00.000Z',
    completedAt: '2026-12-08T10:00:00.000Z',
    curriculumRefs: [{ curriculumId: 'book-a', unitId: 'unit-1' }]
  };
  const beforeCompletion = event({ id: 'before-old-completion', date: '2026-12-07', correctCount: 3 });
  const build = (existingTasks, practiceEvents) => buildEvidenceBasedDailyPlan({
    practiceEvents,
    reviews: [],
    existingTasks,
    today,
    availableMinutes: 25,
    planBuilder: candidates => ({
      tasks: candidates.map(candidate => ({
        subject: candidate.subject, title: candidate.title, minutes: 25
      }))
    })
  });

  const oldCompletedHeld = build([oldCompletedTask], [beforeCompletion]);
  assert.equal(oldCompletedHeld.valid, true);
  assert.deepEqual(oldCompletedHeld.tasks, []);
  assert.equal(oldCompletedHeld.diagnostics.recentlyPlannedPracticeCount, 1);

  const newerEvidence = event({ id: 'after-old-completion', date: today, correctCount: 3 });
  const oldCompletedReleased = build([oldCompletedTask], [beforeCompletion, newerEvidence]);
  assert.equal(oldCompletedReleased.valid, true);
  assert.equal(oldCompletedReleased.tasks.length, 1);
  assert.equal(oldCompletedReleased.tasks[0].recommendationSource, 'practice');

  const recentUnfinished = {
    ...oldCompletedTask,
    id: 'recent-unfinished',
    date: '2026-12-12',
    done: false,
    completedAt: undefined,
    createdAt: '2026-12-12T08:00:00.000Z'
  };
  const unfinishedHeld = build([recentUnfinished], [newerEvidence]);
  assert.equal(unfinishedHeld.valid, true);
  assert.deepEqual(unfinishedHeld.tasks, []);

  const oldUnfinished = {
    ...recentUnfinished,
    id: 'old-unfinished',
    date: '2026-12-09',
    createdAt: '2026-12-09T08:00:00.000Z'
  };
  const unfinishedReleased = build([oldUnfinished], [newerEvidence]);
  assert.equal(unfinishedReleased.valid, true);
  assert.equal(unfinishedReleased.tasks.length, 1);
  assert.equal(unfinishedReleased.tasks[0].recommendationSource, 'practice');
});
