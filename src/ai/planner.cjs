'use strict';

const { SUBJECTS } = require('./analyst.cjs');

function isValidDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(value + 'T00:00:00.000Z');
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

function normalizePriorities(priorities = {}) {
  const result = {};
  for (const subject of SUBJECTS) {
    const value = priorities[subject];
    result[subject] = Number.isFinite(value) ? Math.max(0, Math.min(5, value)) : 0;
  }
  return result;
}

function draftStudyPlan(input) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) throw new TypeError('input must be an object');
  if (!isValidDate(input.startDate)) throw new TypeError('startDate must be a real YYYY-MM-DD date');
  if (!Array.isArray(input.availableMinutes) || input.availableMinutes.length !== 7) {
    throw new TypeError('availableMinutes must contain seven daily availability values');
  }
  const availability = input.availableMinutes.map(value => {
    if (!Number.isInteger(value) || value < 0 || value > 480) throw new RangeError('daily availability must be between 0 and 480 minutes');
    return value;
  });
  const weeklyCapacity = availability.reduce((sum, value) => sum + value, 0);
  if (weeklyCapacity === 0) throw new RangeError('at least one available study period is required');

  const priorities = normalizePriorities(input.priorities);
  const totalWeight = Object.values(priorities).reduce((sum, value) => sum + value, 0);
  const weights = totalWeight > 0
    ? priorities
    : Object.fromEntries(SUBJECTS.map(subject => [subject, 1]));

  const slots = SUBJECTS.map(subject => ({ subject, minutes: 0, weight: weights[subject] }))
    .filter(item => item.weight > 0);
  const requested = Number.isInteger(input.targetWeeklyMinutes) && input.targetWeeklyMinutes > 0
    ? Math.min(input.targetWeeklyMinutes, weeklyCapacity)
    : weeklyCapacity;
  const target = Math.min(requested, 7 * 240, weeklyCapacity);
  let remaining = target;

  while (remaining > 0) {
    const active = slots.filter(slot => slot.minutes < 7 * 240);
    if (!active.length) break;
    const weightSum = active.reduce((sum, slot) => sum + slot.weight, 0);
    let distributed = 0;
    for (const slot of active) {
      const share = Math.max(1, Math.floor(remaining * slot.weight / weightSum));
      const allocation = Math.min(share, remaining, 7 * 240 - slot.minutes);
      slot.minutes += allocation;
      distributed += allocation;
      if (distributed >= remaining) break;
    }
    if (distributed === 0) break;
    remaining -= distributed;
  }

  const days = availability.map((available, index) => ({
    date: new Date(new Date(input.startDate + 'T00:00:00.000Z').getTime() + index * 86400000).toISOString().slice(0, 10),
    available_minutes: available,
    tasks: []
  }));

  const remainingBySubject = slots.map(slot => ({ subject: slot.subject, remaining: slot.minutes }));
  for (const day of days) {
    let capacity = Math.min(day.available_minutes, 240);
    while (capacity >= 15) {
      const next = remainingBySubject
        .filter(item => item.remaining >= 15)
        .sort((a, b) => b.remaining - a.remaining)[0];
      if (!next) break;
      const minutes = Math.min(60, capacity, next.remaining);
      if (minutes < 15) break;
      day.tasks.push({ subject: next.subject, minutes });
      next.remaining -= minutes;
      capacity -= minutes;
    }
  }

  const allocated = days.reduce((sum, day) => sum + day.tasks.reduce((daySum, task) => daySum + task.minutes, 0), 0);
  const subjectTotals = Object.fromEntries(SUBJECTS.map(subject => [
    subject,
    days.reduce((sum, day) => sum + day.tasks.filter(task => task.subject === subject).reduce((n, task) => n + task.minutes, 0), 0)
  ]));

  return {
    start_date: input.startDate,
    end_date: days[6].date,
    target_minutes: target,
    allocated_minutes: allocated,
    unallocated_minutes: Math.max(0, target - allocated),
    days,
    subject_minutes: subjectTotals,
    notes: [
      '各日の利用可能時間を超えないように配分しています。',
      '1日あたりの学習計画は最大240分です。',
      'この案は下書きであり、本人の確認なしに予定へ反映されません。'
    ]
  };
}

function createPlannerAdapter() {
  return async function plannerAdapter(request) {
    const plan = draftStudyPlan(request.context);
    return {
      schema_version: 1,
      request_id: request.request_id,
      status: 'ok',
      summary: '利用可能時間と科目の優先度から、7日間の学習計画案を作成しました。',
      findings: [{
        claim: '週あたり' + plan.allocated_minutes + '分の学習計画案を作成しました。',
        evidence: [
          '期間: ' + plan.start_date + '〜' + plan.end_date,
          '計画時間: ' + plan.allocated_minutes + '分',
          '未配分: ' + plan.unallocated_minutes + '分'
        ],
        confidence: 1
      }],
      proposals: [{
        proposal_id: 'plan_' + request.request_id,
        action_type: 'plan.draft',
        description: '7日間の学習計画案を確認する。',
        payload: plan,
        requires_confirmation: true
      }],
      uncertainties: plan.unallocated_minutes > 0 ? ['利用可能時間や1日上限のため、目標時間の一部を配分できませんでした。'] : []
    };
  };
}

module.exports = { draftStudyPlan, createPlannerAdapter };
