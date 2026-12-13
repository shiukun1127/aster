'use strict';

/**
 * Build a read-only weekly learning summary.
 *
 * Review actions are counted from immutable history events (history[].date),
 * never from a review's current terminal completed flag. Due occurrences use
 * the dueDate snapshot on history events plus the current dueDate of active
 * review items. Legacy events without dueDate remain valid completion events,
 * but cannot be used to reconstruct a historical due occurrence.
 */
function buildWeeklyLearningReport({
  records = [],
  studyTasks = [],
  reviews = [],
  from,
  to
} = {}) {
  if (!isIsoDate(from) || !isIsoDate(to) || from > to) {
    throw new TypeError('from/to must be valid ISO dates with from <= to');
  }

  const inRange = date => isIsoDate(date) && date >= from && date <= to;
  const safeRecords = Array.isArray(records) ? records : [];
  const safeTasks = Array.isArray(studyTasks) ? studyTasks : [];
  const safeReviews = Array.isArray(reviews) ? reviews : [];

  const periodRecords = safeRecords.filter(record => record && inRange(record.date));
  const periodTasks = safeTasks.filter(task => task && inRange(task.date));
  const reviewEvents = [];
  const seenEvents = new Set();
  const dueOccurrences = new Set();
  const completedReviewIds = new Set();

  for (let reviewIndex = 0; reviewIndex < safeReviews.length; reviewIndex++) {
    const review = safeReviews[reviewIndex];
    if (!review || typeof review !== 'object') continue;
    const reviewId = typeof review.id === 'string' && review.id
      ? review.id
      : null;
    const reviewKey = reviewId ? ['id', reviewId] : ['index', reviewIndex];
    const history = Array.isArray(review.history) ? review.history : [];

    for (let eventIndex = 0; eventIndex < history.length; eventIndex++) {
      const event = history[eventIndex];
      if (!event || typeof event !== 'object' || !inRange(event.date)) continue;
      // Only explicit event IDs establish duplicate identity. Legacy entries
      // without IDs are distinct array events, even if their snapshots match.
      const identity = typeof event.id === 'string' && event.id
        ? ['id', event.id]
        : ['index', eventIndex];
      const key = JSON.stringify([reviewKey, identity]);
      if (seenEvents.has(key)) continue;
      seenEvents.add(key);
      reviewEvents.push(event);
      if (reviewId) completedReviewIds.add(reviewId);
    }

    // Historical due-date snapshots survive schedule advancement. Count each
    // distinct due occurrence once, even if the same history event was duplicated.
    for (const event of history) {
      // A historical due-date snapshot belongs to this report only when the
      // corresponding completion event itself falls inside the report period.
      if (!event || typeof event !== 'object' ||
          !inRange(event.date) || !inRange(event.dueDate)) continue;
      dueOccurrences.add(JSON.stringify([reviewKey, event.dueDate]));
    }

    // An unfinished item contributes its current scheduled due occurrence.
    if (review.completed !== true && inRange(review.dueDate)) {
      dueOccurrences.add(JSON.stringify([reviewKey, review.dueDate]));
    }
  }

  const subjectMinutes = {};
  let studyMinutes = 0;
  for (const record of periodRecords) {
    const minutes = Number(record.minutes);
    if (!Number.isFinite(minutes) || minutes <= 0) continue;
    studyMinutes += minutes;
    if (typeof record.subject === 'string' && record.subject) {
      subjectMinutes[record.subject] = (subjectMinutes[record.subject] || 0) + minutes;
    }
  }

  // A dated row with invalid/zero minutes is still a stored record, but
  // it is not evidence that the user actually studied on that day.
  const studiedDays = new Set(periodRecords
    .filter(record => Number.isFinite(Number(record.minutes)) && Number(record.minutes) > 0)
    .map(record => record.date));
  const completedTasks = periodTasks.filter(task => task.done === true).length;

  return {
    from,
    to,
    studyMinutes,
    studyRecordCount: periodRecords.length,
    studiedDayCount: studiedDays.size,
    plannedTaskCount: periodTasks.length,
    completedTaskCount: completedTasks,
    completedReviewActionCount: reviewEvents.length,
    completedReviewItemCount: completedReviewIds.size,
    dueReviewOccurrenceCount: dueOccurrences.size,
    reviewEventsMissingDueDate: reviewEvents.filter(event => !isIsoDate(event.dueDate)).length,
    subjectMinutes
  };
}

function isIsoDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(value + 'T00:00:00.000Z');
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

module.exports = { buildWeeklyLearningReport };
