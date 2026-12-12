'use strict';

const AGENT_CONTEXTS = Object.freeze(['ANALYST', 'PLANNER', 'TUTOR', 'GAME_MASTER', 'ARCHIVIST']);

function isPlainObject(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const prototype = Object.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null;
}

function clone(value) {
  return JSON.parse(JSON.stringify(value));
}

function freezeDeep(value) {
  if (value && typeof value === 'object' && !Object.isFrozen(value)) {
    for (const child of Object.values(value)) freezeDeep(child);
    Object.freeze(value);
  }
  return value;
}

function selectAgentContext(snapshot, agent) {
  if (!isPlainObject(snapshot) || snapshot.schema_version !== 1 ||
      !isPlainObject(snapshot.learning) || !isPlainObject(snapshot.game) ||
      !isPlainObject(snapshot.planning)) {
    throw new TypeError('a valid ASTER read-only snapshot is required');
  }
  if (!AGENT_CONTEXTS.includes(agent)) throw new TypeError('unknown AI agent');

  const base = {
    schema_version: 1,
    generated_for_date: snapshot.generated_for_date
  };
  const current7 = snapshot.learning.current_7_days;
  const previous7 = snapshot.learning.previous_7_days;
  const safeLearning = () => ({
    current_7_days: clone(current7),
    previous_7_days: clone(previous7),
    streak: clone(snapshot.learning.streak)
  });

  let context;
  switch (agent) {
    case 'ANALYST':
      context = {
        ...base,
        learning: {
          total_minutes: snapshot.learning.total_minutes,
          total_record_count: snapshot.learning.total_record_count,
          ...safeLearning()
        },
        latest_mock_exam: snapshot.latest_mock_exam === null ? null : clone(snapshot.latest_mock_exam)
      };
      break;
    case 'PLANNER':
      context = {
        ...base,
        learning: {
          current_7_days: {
            start_date: current7.start_date,
            end_date: current7.end_date,
            total_minutes: current7.total_minutes,
            subject_minutes: clone(current7.subject_minutes),
            daily_minutes: clone(current7.daily_minutes)
          }
        },
        planning: clone(snapshot.planning)
      };
      break;
    case 'TUTOR':
      context = {
        ...base,
        learning: {
          current_7_days: {
            subject_minutes: clone(current7.subject_minutes)
          }
        },
        curriculum_progress: clone(snapshot.planning.curriculum_progress)
      };
      break;
    case 'GAME_MASTER':
      context = {
        ...base,
        learning: {
          current_7_days: {
            start_date: current7.start_date,
            end_date: current7.end_date,
            total_minutes: current7.total_minutes,
            subject_minutes: clone(current7.subject_minutes),
            active_days: current7.active_days
          }
        },
        game: clone(snapshot.game)
      };
      break;
    case 'ARCHIVIST':
      context = {
        ...base,
        learning: {
          current_7_days: {
            start_date: current7.start_date,
            end_date: current7.end_date,
            active_days: current7.active_days,
            subject_minutes: clone(current7.subject_minutes)
          },
          streak: clone(snapshot.learning.streak)
        }
      };
      break;
  }
  return freezeDeep(context);
}

module.exports = { AGENT_CONTEXTS, selectAgentContext };
