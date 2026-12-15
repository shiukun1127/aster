'use strict';

function isObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function safeRelativePath(value) {
  return typeof value === 'string' &&
    value.length > 0 &&
    !value.startsWith('/') &&
    !value.includes('\\') &&
    !value.split('/').some(part => part === '..' || part === '.' || part === '');
}

/**
 * Read-only reconciliation of a manifest snapshot, repository file paths,
 * and runtime references. This function never reads or writes the filesystem.
 * The caller supplies already-enumerated paths from a trusted repository scan.
 */
function auditAssetInventory({ manifest, files, runtimeReferences } = {}) {
  if (!isObject(manifest) || !Array.isArray(manifest.characters)) {
    throw new TypeError('manifest.characters must be an array');
  }
  if (!Array.isArray(files) || !files.every(safeRelativePath)) {
    throw new TypeError('files must be safe repository-relative paths');
  }
  if (!Array.isArray(runtimeReferences) || !runtimeReferences.every(ref =>
    isObject(ref) && typeof ref.assetId === 'string' && safeRelativePath(ref.path)
  )) {
    throw new TypeError('runtimeReferences must contain assetId and safe relative path');
  }

  const records = [];
  for (const character of manifest.characters) {
    if (!isObject(character) || !Array.isArray(character.assets)) continue;
    for (const asset of character.assets) {
      if (isObject(asset) && typeof asset.assetId === 'string') {
        records.push({ ...asset, characterId: character.characterId, manifestRecord: true });
      }
    }
  }

  const currentMainAssets = Array.isArray(manifest.currentMainAssets) ? manifest.currentMainAssets
    .filter(asset => isObject(asset) && typeof asset.assetId === 'string' && safeRelativePath(asset.path))
    .map(asset => ({ ...asset, plannedPath: asset.path, localizationStatus: asset.existsOnMain ? 'localized' : 'pending', manifestRecord: false })) : [];
  const allEntries = [...records, ...currentMainAssets];

  const ids = new Map();
  for (const asset of allEntries) {
    ids.set(asset.assetId, (ids.get(asset.assetId) || 0) + 1);
  }

  const fileSet = new Set(files);
  const manifestPaths = new Set(allEntries.filter(asset => safeRelativePath(asset.plannedPath)).map(asset => asset.plannedPath));
  const localizedMissingFiles = records
    .filter(asset => asset.localizationStatus === 'localized' && safeRelativePath(asset.plannedPath) && !fileSet.has(asset.plannedPath))
    .map(asset => ({ assetId: asset.assetId, characterId: asset.characterId, path: asset.plannedPath }));

  const plannedButNotLocalized = records
    .filter(asset => asset.localizationStatus !== 'localized')
    .map(asset => ({ assetId: asset.assetId, characterId: asset.characterId, status: asset.localizationStatus || 'unknown' }));

  const runtimeMissingFiles = runtimeReferences
    .filter(ref => !fileSet.has(ref.path))
    .map(ref => ({ assetId: ref.assetId, path: ref.path }));

  const runtimeUnregistered = runtimeReferences
    .filter(ref => !records.some(asset => asset.assetId === ref.assetId))
    .map(ref => ({ assetId: ref.assetId, path: ref.path }));

  const referencedPaths = new Set(runtimeReferences.map(ref => ref.path));
  const unreferencedFiles = files.filter(file => !manifestPaths.has(file) && !referencedPaths.has(file));

  const candidateNotApproved = records
    .filter(asset => asset.localizationStatus === 'localized' && asset.approvalStatus !== 'approved')
    .map(asset => ({ assetId: asset.assetId, approvalStatus: asset.approvalStatus || 'unknown' }));

  return {
    readOnly: true,
    manifestAssetCount: records.length,
    duplicateAssetIds: [...ids.entries()].filter(([, count]) => count > 1).map(([assetId, count]) => ({ assetId, count })),
    localizedMissingFiles,
    runtimeMissingFiles,
    runtimeUnregistered,
    unreferencedFiles,
    plannedButNotLocalized,
    candidateNotApproved
  };
}

module.exports = { auditAssetInventory, safeRelativePath };
