(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.ASTERStoryScenes = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const normalizedEpisodes = new WeakSet();

  function asOptionalId(value) {
    return typeof value === 'string' && value.trim() ? value.trim() : null;
  }

  function freezeScene(scene) {
    return Object.freeze({
      id: scene.id,
      speakerId: asOptionalId(scene.speakerId),
      expressionId: asOptionalId(scene.expressionId),
      backgroundId: asOptionalId(scene.backgroundId),
      text: scene.text
    });
  }

  function legacyScene(episode) {
    const presentation = episode.presentation && typeof episode.presentation === 'object'
      ? episode.presentation
      : {};
    return freezeScene({
      id: episode.id + ':scene:1',
      speakerId: presentation.speakerId,
      expressionId: presentation.expressionId,
      backgroundId: presentation.backgroundId,
      text: episode.text
    });
  }

  function normalizeScenes(scenes) {
    if (!Array.isArray(scenes) || scenes.length === 0) return null;
    const seen = new Set();
    const normalized = scenes.map((scene, index) => {
      if (!scene || typeof scene !== 'object' || Array.isArray(scene)) {
        throw new TypeError('Scene ' + index + ' must be an object');
      }
      const id = asOptionalId(scene.id);
      if (!id) throw new TypeError('Scene ' + index + ' needs a stable id');
      if (seen.has(id)) throw new TypeError('Duplicate scene id: ' + id);
      if (typeof scene.text !== 'string') {
        throw new TypeError('Scene ' + id + ' needs string text');
      }
      seen.add(id);
      return freezeScene({
        id,
        speakerId: scene.speakerId,
        expressionId: scene.expressionId,
        backgroundId: scene.backgroundId,
        text: scene.text
      });
    });
    return Object.freeze(normalized);
  }

  function normalizeEpisode(episode) {
    if (!episode || typeof episode !== 'object' || Array.isArray(episode)) {
      throw new TypeError('Episode must be an object');
    }
    const id = asOptionalId(episode.id);
    if (!id) throw new TypeError('Episode needs a stable id');
    if (typeof episode.title !== 'string' || !episode.title.trim()) {
      throw new TypeError('Episode needs a title');
    }

    let scenes = null;
    let usedLegacyFallback = false;
    try {
      scenes = normalizeScenes(episode.scenes);
    } catch (error) {
      if (typeof episode.text !== 'string') throw error;
      usedLegacyFallback = true;
    }

    if (!scenes) {
      if (typeof episode.text !== 'string') {
        throw new TypeError('Legacy episode needs string text when no valid scenes exist');
      }
      scenes = Object.freeze([legacyScene(episode)]);
      usedLegacyFallback = Array.isArray(episode.scenes) && episode.scenes.length > 0;
    }

    const normalized = Object.freeze({
      id,
      title: episode.title,
      eyebrow: typeof episode.eyebrow === 'string' ? episode.eyebrow : '',
      unlock: typeof episode.unlock === 'number' ? episode.unlock : 0,
      text: typeof episode.text === 'string' ? episode.text : scenes.map(scene => scene.text).join('\\n\\n'),
      scenes,
      usedLegacyFallback
    });
    normalizedEpisodes.add(normalized);
    return normalized;
  }

  function getScene(episode, index) {
    const normalized = normalizedEpisodes.has(episode) ? episode : normalizeEpisode(episode);
    if (!Number.isInteger(index) || index < 0 || index >= normalized.scenes.length) return null;
    return normalized.scenes[index];
  }

  function getProgress(episode, index) {
    const normalized = episode && Array.isArray(episode.scenes)
      ? episode
      : normalizeEpisode(episode);
    const total = normalized.scenes.length;
    const safeIndex = Number.isInteger(index) ? Math.min(total - 1, Math.max(0, index)) : 0;
    return Object.freeze({
      current: safeIndex + 1,
      total,
      percent: Math.round((safeIndex + 1) / total * 100)
    });
  }

  return Object.freeze({ normalizeEpisode, getScene, getProgress });
});
