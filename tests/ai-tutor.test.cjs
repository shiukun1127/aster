'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { validateTutorDraft, createTutorAdapter } = require('../src/ai/tutor.cjs');

const sources = ['textbook:chapter-1', 'lesson:unit-2'];
function draft() {
  return {
    topic: '一次関数',
    explanation: '変化の割合と切片を確認する。',
    evidenceRefs: ['textbook:chapter-1'],
    questions: [{
      prompt: '傾きとは何か。',
      answer: 'xが1増えたときのyの増加量。',
      rationale: '一次関数の式から読み取れる。',
      evidenceRefs: ['lesson:unit-2']
    }]
  };
}

test('accepts explanations and questions grounded in supplied source references', () => {
  const result = validateTutorDraft(draft(), sources);
  assert.deepEqual(result.evidence_refs, ['textbook:chapter-1']);
  assert.deepEqual(result.questions[0].evidence_refs, ['lesson:unit-2']);
});

test('rejects missing, unknown, or unbounded source references', () => {
  assert.throws(() => validateTutorDraft(draft(), []), /trusted source/);
  assert.throws(() => validateTutorDraft({ ...draft(), evidenceRefs: ['invented:source'] }, sources), /unknown evidence/);
  assert.throws(() => validateTutorDraft({ ...draft(), evidenceRefs: ['textbook:chapter-1', 'textbook:chapter-1'] }, sources), /trusted source/);
});

test('rejects unknown fields, unsafe objects, and uncited questions', () => {
  assert.throws(() => validateTutorDraft({ ...draft(), unsupported: true }, sources), /unknown field/);
  assert.throws(() => validateTutorDraft({ ...draft(), questions: [{ ...draft().questions[0], evidenceRefs: [] }] }, sources), /needs evidence/);
  const unsafe = JSON.parse('{"topic":"x","explanation":"y","evidenceRefs":["textbook:chapter-1"],"questions":[],"__proto__":{"x":1}}');
  assert.throws(() => validateTutorDraft(unsafe, sources), /safe plain object/);
});

test('returns a confirmation-required proposal and never applies generated learning content', async () => {
  const adapter = createTutorAdapter(async input => {
    assert.deepEqual(input.sourceRefs, sources);
    return draft();
  });
  const result = await adapter({
    request_id: 'tutor_req_01',
    task: 'tutor.explain',
    context: { sourceRefs: sources, subject: '数学' }
  });
  assert.equal(result.proposals.length, 1);
  assert.equal(result.proposals[0].requires_confirmation, true);
  assert.equal(result.proposals[0].action_type, 'tutor.content');
  assert.equal(result.proposals[0].payload.questions.length, 1);
});
