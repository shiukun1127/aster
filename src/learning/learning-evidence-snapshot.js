'use strict';

const DAY_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const VALID_OUTCOMES = new Set(['recalled', 'partial', 'not_recalled']);

function isIsoDay(value) {
  if (typeof value !== 'string' || !DAY_PATTERN.test(value)) return false;
  const parsed = new Date(value + 'T00:00:00.000Z');
  return Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}

function tupleKey(...parts) {
  return JSON.stringify(parts);
}

function positiveMinutes(value) {
  const minutes = Number(value);
  return Number.isFinite(minutes) && minutes > 0 ? minutes : 0;
}

function buildLearningEvidenceSnapshot(records, reviews, curricula, bosses, today) {
  if (!isIsoDay(today)) {
    return { valid: false, reason: 'today must be a valid ISO date' };
  }
  const reportDay = today;
  const reportDate = new Date(reportDay + 'T12:00:00.000Z');
  const ageDays = date => {
    if (!isIsoDay(date)) return null;
    return Math.max(0, Math.floor((reportDate - new Date(date + 'T12:00:00.000Z')) / 86400000));
  };

  const sourceRecords = Array.isArray(records) ? records : [];
  const sourceReviews = Array.isArray(reviews) ? reviews : [];
  const courses = Array.isArray(curricula) ? curricula : [];
  const mockRows = Array.isArray(bosses) ? bosses : [];
  const units = [];
  const integrityWarnings = [];
  const warningKeys = new Set();

  function warn(type, sourceId, curriculumId, unitId, sourceSubject, curriculumSubject) {
    const key = tupleKey(type, sourceId || '', curriculumId, unitId, sourceSubject || '', curriculumSubject || '');
    if (warningKeys.has(key)) return;
    warningKeys.add(key);
    integrityWarnings.push({
      type,
      sourceId: sourceId == null ? null : String(sourceId),
      curriculumId,
      unitId,
      sourceSubject: sourceSubject == null ? null : String(sourceSubject),
      curriculumSubject: curriculumSubject == null ? null : String(curriculumSubject),
      reason: 'subject-mismatch-or-missing'
    });
  }

  function matchingRefs(source, course, sourceId, type) {
    const refs = Array.isArray(source && source.curriculumRefs) ? source.curriculumRefs : [];
    const matched = [];
    const seen = new Set();
    for (const ref of refs) {
      if (!ref || typeof ref.curriculumId !== 'string' || typeof ref.unitId !== 'string') continue;
      const key = tupleKey(ref.curriculumId, ref.unitId);
      if (seen.has(key)) continue;
      seen.add(key);
      if (ref.curriculumId !== course.id) continue;
      if (typeof source.subject !== 'string' || !source.subject ||
          typeof course.subject !== 'string' || !course.subject ||
          source.subject !== course.subject) {
        warn(type, sourceId, ref.curriculumId, ref.unitId, source.subject, course.subject);
        continue;
      }
      matched.push(ref);
    }
    return matched;
  }

  const validRecordRefs = new Map();
  for (const record of sourceRecords) {
    if (!record || !Array.isArray(record.curriculumRefs)) continue;
    for (const course of courses) {
      if (!course || typeof course.id !== 'string') continue;
      const refs = matchingRefs(record, course, record.id, 'record');
      for (const ref of refs) {
        const key = tupleKey(ref.curriculumId, ref.unitId);
        const rows = validRecordRefs.get(key) || [];
        const identity = record.id ? tupleKey('id', String(record.id)) : record;
        if (!rows.some(row => (row.id ? tupleKey('id', String(row.id)) : row) === identity)) rows.push(record);
        validRecordRefs.set(key, rows);
      }
    }
  }

  const validReviewEvents = new Map();
  for (const review of sourceReviews) {
    if (!review || !Array.isArray(review.history)) continue;
    review.history.forEach((event, index) => {
      if (!event || !isIsoDay(event.date) || !VALID_OUTCOMES.has(event.outcome)) return;
      for (const course of courses) {
        if (!course || typeof course.id !== 'string') continue;
        const refs = matchingRefs(event, course, review.id || review.title || index, 'review-event');
        for (const ref of refs) {
          const key = tupleKey(ref.curriculumId, ref.unitId);
          const rows = validReviewEvents.get(key) || [];
          const identity = tupleKey(
            review.id || review.title || '',
            event.date,
            event.dueDate || '',
            event.outcome,
            event.title || review.title || '',
            event.subject,
            (Array.isArray(event.curriculumRefs) ? event.curriculumRefs : [])
              .filter(Boolean)
              .map(item => [String(item.curriculumId || ''), String(item.unitId || '')])
              .sort((a, b) => tupleKey(...a).localeCompare(tupleKey(...b)))
          );
          if (!rows.some(row => row.identity === identity)) {
            rows.push({ event, identity, sourceIndex: index });
          }
          validReviewEvents.set(key, rows);
        }
      }
    });
  }

  for (const course of courses) {
    if (!course || typeof course.id !== 'string' || !Array.isArray(course.units)) continue;
    for (const unit of course.units) {
      if (!unit || typeof unit.id !== 'string') continue;
      const key = tupleKey(course.id, unit.id);
      const linkedRecords = validRecordRefs.get(key) || [];
      const events = (validReviewEvents.get(key) || []).slice()
        .sort((a, b) => a.event.date.localeCompare(b.event.date) || a.sourceIndex - b.sourceIndex);
      const latestStudyDate = linkedRecords.map(record => record.date)
        .filter(isIsoDay).sort().slice(-1)[0] || null;
      const latestReviewDate = events.length ? events[events.length - 1].event.date : null;
      const dates = [latestStudyDate, latestReviewDate].filter(Boolean).sort();
      const latestEvidenceDate = dates.length ? dates[dates.length - 1] : null;
      const lastEvent = events.length ? events[events.length - 1].event : null;
      const recalledDays = new Set(events
        .filter(row => row.event.outcome === 'recalled' && ageDays(row.event.date) !== null && ageDays(row.event.date) <= 30)
        .map(row => row.event.date));
      const outcomeCounts = {
        recalled: events.filter(row => row.event.outcome === 'recalled').length,
        partial: events.filter(row => row.event.outcome === 'partial').length,
        not_recalled: events.filter(row => row.event.outcome === 'not_recalled').length
      };
      let status = 'data_insufficient';
      if (latestEvidenceDate && ageDays(latestEvidenceDate) > 30) status = 'stale';
      else if (lastEvent && (lastEvent.outcome === 'partial' || lastEvent.outcome === 'not_recalled')) status = 'needs_review';
      else if (lastEvent && lastEvent.outcome === 'recalled' && recalledDays.size >= 2) status = 'recall_pattern';
      else if (linkedRecords.length || events.length) status = 'learning';

      units.push({
        curriculumId: course.id,
        unitId: unit.id,
        curriculumName: String(course.name || ''),
        unitName: String(unit.name || ''),
        subject: String(course.subject || ''),
        status,
        recordCount: linkedRecords.length,
        studyMinutes: linkedRecords.reduce((sum, record) => sum + positiveMinutes(record.minutes), 0),
        latestStudyDate,
        reviewCount: events.length,
        outcomeCounts,
        lastOutcome: lastEvent ? lastEvent.outcome : null,
        lastReviewDate: latestReviewDate,
        recalledDays30: recalledDays.size,
        latestEvidenceDate,
        ageDays: ageDays(latestEvidenceDate),
        unitChecked: unit.done === true
      });
    }
  }

  const subjectNames = [...new Set([
    ...courses.map(course => course && course.subject),
    ...mockRows.flatMap(mock => Object.keys(mock && mock.subjectScores || {}))
  ].filter(value => typeof value === 'string' && value))];

  const subjects = subjectNames.map(subject => {
    const subjectUnits = units.filter(unit => unit.subject === subject);
    const subjectUnitIds = new Set(subjectUnits.map(unit => tupleKey(unit.curriculumId, unit.unitId)));
    const subjectRecords = sourceRecords.filter(record =>
      record && record.subject === subject &&
      Array.isArray(record.curriculumRefs) &&
      record.curriculumRefs.some(ref => ref && subjectUnitIds.has(tupleKey(ref.curriculumId, ref.unitId)))
    );
    const uniqueRecordKeys = new Set();
    const uniqueRecords = subjectRecords.filter((record, index) => {
      const key = record.id ? tupleKey('id', String(record.id)) : record;
      if (uniqueRecordKeys.has(key)) return false;
      uniqueRecordKeys.add(key);
      return true;
    });
    const subjectEventKeys = new Set();
    for (const review of sourceReviews) {
      for (const event of Array.isArray(review && review.history) ? review.history : []) {
        if (!event || event.subject !== subject || !isIsoDay(event.date) ||
            !VALID_OUTCOMES.has(event.outcome) || !Array.isArray(event.curriculumRefs)) continue;
        if (!event.curriculumRefs.some(ref => ref && subjectUnitIds.has(tupleKey(ref.curriculumId, ref.unitId)))) continue;
        subjectEventKeys.add(tupleKey(
          review.id || review.title || '',
          event.date,
          event.dueDate || '',
          event.outcome,
          event.title || review.title || '',
          event.subject
        ));
      }
    }
    const latestMock = mockRows
      .filter(mock => {
        const rawScore = mock && mock.subjectScores && mock.subjectScores[subject];
        const hasExplicitScore = rawScore !== null && rawScore !== undefined &&
          !(typeof rawScore === 'string' && rawScore.trim() === '');
        return mock && mock.subjectScores && isIsoDay(mock.date) &&
          mock.date <= reportDay && hasExplicitScore && Number.isFinite(Number(rawScore));
      })
      .sort((a, b) => b.date.localeCompare(a.date))[0] || null;

    return {
      subject,
      unitCount: subjectUnits.length,
      recordCount: uniqueRecords.length,
      reviewCount: subjectEventKeys.size,
      studyMinutes: uniqueRecords.reduce((sum, record) => sum + positiveMinutes(record.minutes), 0),
      statusCounts: {
        data_insufficient: subjectUnits.filter(unit => unit.status === 'data_insufficient').length,
        learning: subjectUnits.filter(unit => unit.status === 'learning').length,
        needs_review: subjectUnits.filter(unit => unit.status === 'needs_review').length,
        recall_pattern: subjectUnits.filter(unit => unit.status === 'recall_pattern').length,
        stale: subjectUnits.filter(unit => unit.status === 'stale').length
      },
      latestMock: latestMock ? {
        date: latestMock.date,
        name: String(latestMock.name || ''),
        score: Number(latestMock.subjectScores[subject])
      } : null
    };
  });

  return {
    units,
    subjects,
    today: reportDay,
    integrityWarningCount: integrityWarnings.length,
    integrityWarnings
  };
}

module.exports = { buildLearningEvidenceSnapshot };
