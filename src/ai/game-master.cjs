'use strict';

const SUBJECTS = Object.freeze(['国語', '数学', '英語', '日本史', '倫理', '理科基礎', '情報']);

function validDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(value + 'T00:00:00.000Z');
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

function buildQuestSuggestion(input) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) throw new TypeError('input must be an object');
  if (!validDate(input.weekStart) || !validDate(input.weekEnd) || input.weekEnd < input.weekStart) {
    throw new TypeError('a valid reporting period is required');
  }
  if (!Number.isInteger(input.weeklyTargetMinutes) || input.weeklyTargetMinutes < 15 || input.weeklyTargetMinutes > 10080) {
    throw new RangeError('weeklyTargetMinutes must be between 15 and 10080');
  }
  if (!input.subjectMinutes || typeof input.subjectMinutes !== 'object' || Array.isArray(input.subjectMinutes)) {
    throw new TypeError('subjectMinutes must be an aggregate object');
  }
  const totals = Object.fromEntries(SUBJECTS.map(subject => {
    const value = input.subjectMinutes[subject] ?? 0;
    if (!Number.isInteger(value) || value < 0 || value > 10080) throw new RangeError('subject totals must be non-negative bounded integers');
    return [subject, value];
  }));
  const totalMinutes = Object.values(totals).reduce((sum, value) => sum + value, 0);
  if (totalMinutes === 0) throw new RangeError('at least one verified subject total is required');
  if (totalMinutes > 10080) throw new RangeError('weekly total exceeds seven days');
  const subject = SUBJECTS.filter(name => totals[name] > 0).sort((a, b) => totals[a] - totals[b])[0] || '英語';
  const gap = Math.max(15, input.weeklyTargetMinutes - totalMinutes);
  const targetMinutes = Math.min(60, Math.max(15, Math.ceil(gap / 15) * 15));
  const xp = 10 + (targetMinutes / 15) * 2;
  return {
    reporting_period: { start: input.weekStart, end: input.weekEnd },
    observed_minutes: totalMinutes,
    weekly_target_minutes: input.weeklyTargetMinutes,
    quest: {
      title: subject + 'の積み上げクエスト',
      description: '今週の学習状況を踏まえ、' + subject + 'に' + targetMinutes + '分取り組む。',
      subject,
      target_minutes: targetMinutes,
      completion_rule: '対象科目の学習記録が目標分に達したら達成候補とする。'
    },
    reward: { xp, currency: 0 },
    rationale: [
      '対象期間の科目別集計のみを使用しています。',
      '報酬は提案値であり、承認前に付与されません。'
    ]
  };
}

function createGameMasterAdapter() {
  return async function gameMasterAdapter(request) {
    const suggestion = buildQuestSuggestion(request.context);
    return {
      schema_version: 1,
      request_id: request.request_id,
      status: 'ok',
      summary: '確認済みの学習集計から、達成可能なクエスト案を作成しました。',
      findings: [{
        claim: '対象期間の学習時間は' + suggestion.observed_minutes + '分です。',
        evidence: [
          '期間: ' + suggestion.reporting_period.start + '〜' + suggestion.reporting_period.end,
          '週目標: ' + suggestion.weekly_target_minutes + '分'
        ],
        confidence: 1
      }],
      proposals: [
        {
          proposal_id: 'quest_' + request.request_id,
          action_type: 'quest.create',
          description: suggestion.quest.title + 'をクエスト候補に追加する。',
          payload: { ...suggestion.quest, reporting_period: suggestion.reporting_period },
          requires_confirmation: true
        },
        {
          proposal_id: 'reward_' + request.request_id,
          action_type: 'game.reward.propose',
          description: 'クエスト達成時の経験値報酬案を確認する。',
          payload: suggestion.reward,
          requires_confirmation: true
        }
      ],
      uncertainties: []
    };
  };
}

module.exports = { buildQuestSuggestion, createGameMasterAdapter };
