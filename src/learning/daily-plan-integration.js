'use strict';

const dailyPlanRecommendationsApi = typeof module === 'object' && module && module.exports
  ? require('./daily-recommendations')
  : globalThis.ASTER && globalThis.ASTER.learning && globalThis.ASTER.learning.dailyRecommendations;
if (!dailyPlanRecommendationsApi) throw new Error('ASTER daily recommendations API is required');
const buildIntegratedEvidencePlan = dailyPlanRecommendationsApi.buildEvidenceBasedDailyPlan;

/**
 * Adapt the persisted ASTER database shape to the evidence planner.
 *
 * This is deliberately read-only: it returns a preview and never writes tasks.
 * Practice evidence is accepted only from the explicit structured
 * db.practiceEvents collection. Free-text records and linked curriculum
 * labels are not converted into question outcomes.
 */
function buildAsterDailyPlanPreview({
  db,
  today,
  availableMinutes,
  planBuilder,
  practiceOptions = {},
  reviewOptions = {},
  maxDueReviewCandidates = 2
} = {}) {
  if (!db || typeof db !== 'object' || Array.isArray(db)) {
    return { valid: false, previewOnly: true, reason: 'db must be an object' };
  }

  // Absence is a valid legacy state; a present malformed value must reach
  // the canonical validator instead of being silently treated as empty.
  const hasPracticeEventStore = Object.prototype.hasOwnProperty.call(db, 'practiceEvents');
  const result = buildIntegratedEvidencePlan({
    practiceEvents: hasPracticeEventStore ? db.practiceEvents : [],
    reviews: Array.isArray(db.reviews) ? db.reviews : [],
    existingTasks: Array.isArray(db.studyTasks) ? db.studyTasks : [],
    today,
    availableMinutes,
    planBuilder,
    practiceOptions,
    reviewOptions,
    maxDueReviewCandidates,
    mockTargets: db.mockTargets && typeof db.mockTargets === 'object' && !Array.isArray(db.mockTargets)
      ? db.mockTargets
      : {},
    mockResults: Array.isArray(db.bosses) ? db.bosses : [],
    studyRecords: Array.isArray(db.records) ? db.records : []
  });

  if (!result.valid) return { ...result, previewOnly: true };
  return {
    ...result,
    previewOnly: true,
    diagnostics: {
      ...result.diagnostics,
      dataAvailability: {
        practiceEvents: hasPracticeEventStore,
        reviews: Array.isArray(db.reviews),
        studyTasks: Array.isArray(db.studyTasks),
        mockResults: Array.isArray(db.bosses),
        studyRecords: Array.isArray(db.records)
      }
    }
  };
}

const dailyPlanIntegrationApi = { buildAsterDailyPlanPreview };
if (typeof module === 'object' && module && module.exports) module.exports = dailyPlanIntegrationApi;
if (typeof globalThis !== 'undefined') {
  const aster = globalThis.ASTER || (globalThis.ASTER = {});
  const learning = aster.learning || (aster.learning = {});
  learning.dailyPlanIntegration = dailyPlanIntegrationApi;
}
