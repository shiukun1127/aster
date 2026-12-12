'use strict';

function boundedText(value, max, min = 1) {
  return typeof value === 'string' && value.length >= min && value.length <= max;
}

function validateTutorDraft(draft, allowedSourceRefs) {
  const plain = value => value && typeof value === 'object' && !Array.isArray(value) &&
    (Object.getPrototypeOf(value) === Object.prototype || Object.getPrototypeOf(value) === null);
  const safeKeys = value => plain(value) &&
    Object.keys(value).every(key => !['__proto__', 'prototype', 'constructor'].includes(key));
  if (!safeKeys(draft)) throw new TypeError('draft must be a safe plain object');
  if (Object.keys(draft).some(key => !['topic', 'explanation', 'evidenceRefs', 'questions'].includes(key))) {
    throw new TypeError('draft contains an unknown field');
  }
  if (!Array.isArray(allowedSourceRefs) || allowedSourceRefs.length === 0 || allowedSourceRefs.length > 100 ||
      allowedSourceRefs.some(ref => !boundedText(ref, 100)) || new Set(allowedSourceRefs).size !== allowedSourceRefs.length) {
    throw new TypeError('trusted source references must be a bounded unique list');
  }
  const allowed = new Set(allowedSourceRefs);
  if (!boundedText(draft.topic, 160)) throw new TypeError('topic is required');
  if (!boundedText(draft.explanation, 3000)) throw new TypeError('explanation is required');
  if (!Array.isArray(draft.evidenceRefs) || draft.evidenceRefs.length === 0 || draft.evidenceRefs.length > 20) {
    throw new TypeError('explanation evidence references are required');
  }
  const evidenceRefs = [...new Set(draft.evidenceRefs)];
  if (evidenceRefs.some(ref => !boundedText(ref, 100) || !allowed.has(ref))) {
    throw new TypeError('draft contains an unknown evidence reference');
  }
  if (!Array.isArray(draft.questions) || draft.questions.length > 10) throw new TypeError('questions must be an array of at most ten items');
  const questions = draft.questions.map((question, index) => {
    if (!safeKeys(question) || Object.keys(question).some(key => !['prompt', 'answer', 'rationale', 'evidenceRefs'].includes(key))) {
      throw new TypeError('question ' + index + ' must be a safe object with known fields');
    }
    if (!boundedText(question.prompt, 500) || !boundedText(question.answer, 500) || !boundedText(question.rationale, 800)) {
      throw new TypeError('question ' + index + ' is incomplete');
    }
    if (!Array.isArray(question.evidenceRefs) || question.evidenceRefs.length === 0 || question.evidenceRefs.length > 10) {
      throw new TypeError('question ' + index + ' needs evidence references');
    }
    const refs = [...new Set(question.evidenceRefs)];
    if (refs.some(ref => !boundedText(ref, 100) || !allowed.has(ref))) throw new TypeError('question ' + index + ' cites an unknown source');
    return { prompt: question.prompt, answer: question.answer, rationale: question.rationale, evidence_refs: refs };
  });
  return {
    topic: draft.topic,
    explanation: draft.explanation,
    evidence_refs: evidenceRefs,
    questions
  };
}

function createTutorAdapter(contentProvider) {
  if (typeof contentProvider !== 'function') throw new TypeError('contentProvider must be a function');
  return async function tutorAdapter(request) {
    const { sourceRefs, ...learningRequest } = request.context;
    if (!Array.isArray(sourceRefs)) throw new TypeError('sourceRefs are required');
    const generated = await contentProvider({
      task: request.task,
      context: learningRequest,
      sourceRefs: [...sourceRefs]
    });
    const draft = validateTutorDraft(generated, sourceRefs);
    const actionType = 'tutor.content';
    return {
      schema_version: 1,
      request_id: request.request_id,
      status: 'ok',
      summary: '指定された教材の根拠に紐づく解説・演習案を作成しました。内容を確認してから利用してください。',
      findings: [{
        claim: '「' + draft.topic + '」の解説と' + draft.questions.length + '問の演習案を作成しました。',
        evidence: draft.evidence_refs,
        confidence: 1
      }],
      proposals: [{
        proposal_id: 'tutor_' + request.request_id,
        action_type: actionType,
        description: '根拠付きの解説・演習案を確認する。',
        payload: draft,
        requires_confirmation: true
      }],
      uncertainties: []
    };
  };
}

module.exports = { validateTutorDraft, createTutorAdapter };
