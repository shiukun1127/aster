(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.ASTERStoryAssetResolver = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  function toId(value) {
    return typeof value === 'string' && value.trim() ? value.trim() : null;
  }

  function asIdSet(companionIds) {
    if (companionIds instanceof Set) return companionIds;
    if (Array.isArray(companionIds)) return new Set(companionIds.filter(id => typeof id === 'string'));
    if (companionIds && typeof companionIds === 'object') return new Set(Object.keys(companionIds));
    return new Set();
  }

  function isReady(entry, failedPaths) {
    return Boolean(entry && entry.status === 'ready' &&
      typeof entry.src === 'string' && entry.src &&
      !failedPaths.has(entry.src));
  }

  function resolveSceneAssets(scene, manifest, companionIds, options) {
    const safeScene = scene && typeof scene === 'object' ? scene : {};
    const safeManifest = manifest && typeof manifest === 'object' ? manifest : {};
    const knownCompanions = asIdSet(companionIds);
    const failedPaths = new Set(
      options && Array.isArray(options.failedPaths)
        ? options.failedPaths.filter(value => typeof value === 'string')
        : []
    );

    const requestedSpeakerId = toId(safeScene.speakerId);
    const speakerId = requestedSpeakerId && knownCompanions.has(requestedSpeakerId)
      ? requestedSpeakerId
      : null;

    let portrait = Object.freeze({
      status: 'generic',
      src: null,
      expressionId: null,
      usedFallback: true,
      reason: speakerId ? 'no-ready-portrait' : 'unknown-speaker'
    });

    if (speakerId) {
      const character = safeManifest.characters && safeManifest.characters[speakerId];
      const expressions = character && character.expressions && typeof character.expressions === 'object'
        ? character.expressions
        : {};
      const requestedExpressionId = toId(safeScene.expressionId);
      const requestedEntry = requestedExpressionId ? expressions[requestedExpressionId] : null;

      if (isReady(requestedEntry, failedPaths)) {
        portrait = Object.freeze({
          status: 'ready',
          src: requestedEntry.src,
          expressionId: requestedExpressionId,
          usedFallback: false,
          reason: null
        });
      } else {
        const neutralEntry = expressions.neutral;
        if (isReady(neutralEntry, failedPaths)) {
          portrait = Object.freeze({
            status: 'ready',
            src: neutralEntry.src,
            expressionId: 'neutral',
            usedFallback: true,
            reason: requestedExpressionId ? 'missing-or-unavailable-expression' : 'default-neutral'
          });
        }
      }
    }

    const requestedBackgroundId = toId(safeScene.backgroundId);
    const backgroundEntry = requestedBackgroundId && safeManifest.backgrounds
      ? safeManifest.backgrounds[requestedBackgroundId]
      : null;
    const background = isReady(backgroundEntry, failedPaths)
      ? Object.freeze({ status: 'ready', src: backgroundEntry.src, backgroundId: requestedBackgroundId, usedFallback: false })
      : Object.freeze({ status: 'keep-current', src: null, backgroundId: null, usedFallback: true });

    return Object.freeze({
      speakerId,
      portrait,
      background
    });
  }

  return Object.freeze({ resolveSceneAssets });
});
