'use strict';

const SUBJECTS = Object.freeze(['国語', '数学', '英語', '日本史', '倫理', '理科基礎', '情報']);

function validDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(value + 'T00:00:00.000Z');
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

function addDays(date, amount) {
  const value = new Date(date + 'T00:00:00.000Z');
  value.setUTCDate(value.getUTCDate() + amount);
  return value.toISOString().slice(0, 10);
}

function analyzeStudyRecords(records, options = {}) {
  if (!Array.isArray(records)) throw new TypeError('records must be an array');
  const endDate = options.endDate;
  if (!validDate(endDate)) throw new TypeError('endDate must be a real YYYY-MM-DD date');

  const clean = records.filter(record =>
    record && typeof record === 'object' && !Array.isArray(record) &&
    validDate(record.date) && SUBJECTS.includes(record.subject) &&
    Number.isFinite(Number(record.minutes)) && Number(record.minutes) > 0 &&
    Number(record.minutes) <= 1440
  );
  const startCurrent = addDays(endDate, -6);
  const startPrevious = addDays(endDate, -13);
  const endPrevious = addDays(endDate, -7);
  const current = clean.filter(record => record.date >= startCurrent && record.date <= endDate);
  const previous = clean.filter(record => record.date >= startPrevious && record.date <= endPrevious);
  const sum = list => list.reduce((total, record) => total + Number(record.minutes), 0);
  const subjectTotals = Object.fromEntries(SUBJECTS.map(subject => [
    subject, sum(current.filter(record => record.subject === subject))
  ]));
  const activeDays = new Set(current.map(record => record.date)).size;
  const currentMinutes = sum(current);
  const previousMinutes = sum(previous);
  const findings = [];

  if (currentMinutes > 0) {
    findings.push({
      claim: '直近7日間の学習時間は' + currentMinutes + '分です。',
      evidence: ['対象期間: ' + startCurrent + '〜' + endDate, '学習日数: ' + activeDays + '/7日'],
      confidence: 1
    });
  } else {
    findings.push({
      claim: '直近7日間の学習記録がありません。',
      evidence: ['対象期間: ' + startCurrent + '〜' + endDate],
      confidence: 1
    });
  }

  if (previousMinutes > 0) {
    const difference = currentMinutes - previousMinutes;
    const direction = difference > 0 ? '増加' : difference < 0 ? '減少' : '変化なし';
    findings.push({
      claim: '前の7日間と比べて学習時間は' + direction + 'です。',
      evidence: ['直近7日間: ' + currentMinutes + '分', '前の7日間: ' + previousMinutes + '分', '差: ' + (difference > 0 ? '+' : '') + difference + '分'],
      confidence: 1
    });
  }

  const ranked = SUBJECTS.map(subject => ({ subject, minutes: subjectTotals[subject] }))
    .filter(item => item.minutes > 0)
    .sort((a, b) => b.minutes - a.minutes);
  if (ranked.length) {
    findings.push({
      claim: '直近7日間で最も学習時間が多い科目は' + ranked[0].subject + 'です。',
      evidence: ranked.slice(0, 3).map(item => item.subject + ': ' + item.minutes + '分'),
      confidence: 1
    });
  }

  return {
    period: { start: startCurrent, end: endDate },
    metrics: {
      total_minutes: currentMinutes,
      previous_total_minutes: previousMinutes,
      active_days: activeDays,
      subject_minutes: subjectTotals,
      valid_record_count: current.length
    },
    findings
  };
}

function createAnalystAdapter(recordsProvider) {
  if (typeof recordsProvider !== 'function') throw new TypeError('recordsProvider must be a function');
  return async function analystAdapter(request) {
    const records = await recordsProvider();
    const result = analyzeStudyRecords(records, { endDate: request.context.endDate });
    return {
      schema_version: 1,
      request_id: request.request_id,
      status: 'ok',
      summary: '直近7日間の学習状況を記録データから集計しました。',
      findings: result.findings,
      proposals: [],
      uncertainties: result.metrics.valid_record_count === 0 ? ['分析対象期間に有効な学習記録がありません。'] : []
    };
  };
}

module.exports = { SUBJECTS, analyzeStudyRecords, createAnalystAdapter };
