(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.ASTERCompanionProgress = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const EMPTY = () => ({ version: 1, episodes: {} });

  function episodeId(value) {
    if (typeof value !== 'string' || !value.trim()) {
      throw new TypeError('Episode progress needs a stable episode id');
    }
    const id = value.trim();
    if (id === '__proto__' || id === 'prototype' || id === 'constructor') {
      throw new TypeError('Reserved episode id');
    }
    return id;
  }

  function timestamp(value) {
    if (typeof value !== 'string' || !value.trim() || !Number.isFinite(Date.parse(value))) return null;
    return value;
  }

  function normalizeRecord(record) {
    if (!record || typeof record !== 'object' || Array.isArray(record)) return null;
    const openedAt = timestamp(record.openedAt);
    const completedAt = timestamp(record.completedAt);
    const lastOpenedAt = timestamp(record.lastOpenedAt);
    return {
      opened: record.opened === true || Boolean(openedAt || completedAt || lastOpenedAt),
      openedAt: openedAt || completedAt,
      completedAt,
      lastOpenedAt: lastOpenedAt || openedAt || completedAt
    };
  }

  function normalizeProgress(value, legacyOpenedIds) {
    const result = EMPTY();
    const source = value && typeof value === 'object' && !Array.isArray(value)
      ? value.episodes
      : null;
    if (source && typeof source === 'object' && !Array.isArray(source)) {
      for (const [rawId, rawRecord] of Object.entries(source)) {
        let id;
        try { id = episodeId(rawId); } catch (_) { continue; }
        const record = normalizeRecord(rawRecord);
        if (record && (record.opened || record.openedAt || record.completedAt || record.lastOpenedAt)) {
          result.episodes[id] = record;
        }
      }
    }

    // Legacy storyRead only proves that an episode was opened in the old UI.
    // It must never be promoted to completed because the old UI marked it read on open.
    const legacyIds = Array.isArray(legacyOpenedIds)
      ? legacyOpenedIds
      : legacyOpenedIds && typeof legacyOpenedIds === 'object'
        ? Object.keys(legacyOpenedIds).filter(id => legacyOpenedIds[id])
        : [];
    for (const rawId of legacyIds) {
      let id;
      try { id = episodeId(rawId); } catch (_) { continue; }
      if (!result.episodes[id]) {
        result.episodes[id] = { opened: true, openedAt: null, completedAt: null, lastOpenedAt: null };
      }
    }
    return result;
  }

  function markOpened(value, id, at) {
    id = episodeId(id);
    const when = timestamp(at);
    if (!when) throw new TypeError('A valid opened timestamp is required');
    const next = normalizeProgress(value);
    const previous = next.episodes[id] || { opened: false, openedAt: null, completedAt: null, lastOpenedAt: null };
    next.episodes[id] = {
      opened: true,
      openedAt: previous.openedAt || when,
      completedAt: previous.completedAt,
      lastOpenedAt: when
    };
    return next;
  }

  function markCompleted(value, id, at) {
    id = episodeId(id);
    const when = timestamp(at);
    if (!when) throw new TypeError('A valid completion timestamp is required');
    const next = normalizeProgress(value);
    const previous = next.episodes[id] || { openedAt: null, completedAt: null, lastOpenedAt: null };
    next.episodes[id] = {
      opened: true,
      openedAt: previous.openedAt || when,
      completedAt: previous.completedAt || when,
      lastOpenedAt: previous.lastOpenedAt || when
    };
    return next;
  }

  function getStatus(value, id, unlocked) {
    id = episodeId(id);
    const normalized = normalizeProgress(value);
    const record = normalized.episodes[id] || { opened: false, openedAt: null, completedAt: null, lastOpenedAt: null };
    const isUnlocked = unlocked === true;
    const completed = Boolean(record.completedAt);
    return Object.freeze({
      unlocked: isUnlocked,
      opened: record.opened === true || Boolean(record.openedAt || record.lastOpenedAt || completed),
      completed,
      canOpen: isUnlocked,
      canReplay: isUnlocked && completed,
      openedAt: record.openedAt,
      completedAt: record.completedAt,
      lastOpenedAt: record.lastOpenedAt
    });
  }

  return Object.freeze({ normalizeProgress, markOpened, markCompleted, getStatus });
});
