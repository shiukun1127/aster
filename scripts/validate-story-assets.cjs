#!/usr/bin/env node
'use strict';

const fs = require('node:fs');
const path = require('node:path');

const MIME_BY_EXTENSION = Object.freeze({
  '.png': 'image/png',
  '.webp': 'image/webp'
});

function isPlainObject(value) {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function readImageMetadata(filePath, mime) {
  const bytes = fs.readFileSync(filePath);

  if (mime === 'image/png') {
    const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
    if (bytes.length < 26 || !bytes.subarray(0, 8).equals(signature) || bytes.toString('ascii', 12, 16) !== 'IHDR') {
      throw new Error('Invalid or truncated PNG image');
    }
    const width = bytes.readUInt32BE(16);
    const height = bytes.readUInt32BE(20);
    const colorType = bytes[25];
    if (![0, 2, 3, 4, 6].includes(colorType)) throw new Error('Unsupported PNG color type');
    let hasTransparency = colorType === 4 || colorType === 6;
    let offset = 8;
    while (offset + 12 <= bytes.length) {
      const length = bytes.readUInt32BE(offset);
      const chunkType = bytes.toString('ascii', offset + 4, offset + 8);
      const chunkEnd = offset + 12 + length;
      if (chunkEnd > bytes.length) break;
      if (chunkType === 'tRNS') hasTransparency = true;
      if (chunkType === 'IDAT' || chunkType === 'IEND') break;
      offset = chunkEnd;
    }
    return { width, height, alpha: hasTransparency };
  }

  if (mime === 'image/webp') {
    if (bytes.length < 30 || bytes.toString('ascii', 0, 4) !== 'RIFF' || bytes.toString('ascii', 8, 12) !== 'WEBP') {
      throw new Error('Invalid or truncated WebP image');
    }
    const chunk = bytes.toString('ascii', 12, 16);
    if (chunk !== 'VP8X') throw new Error('Only extended WebP (VP8X) is currently supported by the metadata validator');
    const flags = bytes[20];
    const width = 1 + bytes.readUIntLE(24, 3);
    const height = 1 + bytes.readUIntLE(27, 3);
    return { width, height, alpha: Boolean(flags & 0x10) };
  }

  throw new Error('Unsupported image MIME type: ' + mime);
}

function validateStoryAssetManifest(manifest, assetRoot) {
  const errors = [];
  const seenPaths = new Set();
  const root = path.resolve(assetRoot);

  function issue(where, message) {
    errors.push(where + ': ' + message);
  }

  function validateEntry(entry, where) {
    if (!isPlainObject(entry)) {
      issue(where, 'must be an object');
      return;
    }

    const status = entry.status;
    if (!['planned', 'ready'].includes(status)) issue(where, 'status must be planned or ready');

    if (typeof entry.src !== 'string' || !entry.src.trim()) {
      issue(where, 'src must be a non-empty local path');
      return;
    }
    if (entry.src.includes('\\') || entry.src.startsWith('/') || /^[a-z][a-z0-9+.-]*:/i.test(entry.src) || entry.src.split('/').includes('..')) {
      issue(where, 'src must be a repository-local relative path without traversal');
      return;
    }

    const resolved = path.resolve(root, entry.src);
    if (resolved !== root && !resolved.startsWith(root + path.sep)) {
      issue(where, 'src escapes the asset root');
      return;
    }

    if (seenPaths.has(entry.src)) issue(where, 'src is duplicated: ' + entry.src);
    seenPaths.add(entry.src);

    const expectedMime = MIME_BY_EXTENSION[path.extname(entry.src).toLowerCase()];
    if (!expectedMime) issue(where, 'file extension must be .png or .webp');
    if (typeof entry.mime !== 'string' || entry.mime !== expectedMime) {
      issue(where, 'mime must match the supported file extension');
    }

    for (const field of ['width', 'height']) {
      if (!Number.isInteger(entry[field]) || entry[field] <= 0) issue(where, field + ' must be a positive integer');
    }
    if (typeof entry.alpha !== 'boolean') issue(where, 'alpha must be a boolean');

    if (status === 'ready') {
      if (typeof entry.sourceAttachmentId !== 'string' || !entry.sourceAttachmentId.trim()) {
        issue(where, 'ready assets require sourceAttachmentId provenance');
      }
      if (expectedMime && entry.mime === expectedMime) {
        if (!fs.existsSync(resolved)) {
          issue(where, 'ready asset file does not exist: ' + entry.src);
        } else {
          try {
            const realRoot = fs.realpathSync(root);
            const realFile = fs.realpathSync(resolved);
            if (realFile !== realRoot && !realFile.startsWith(realRoot + path.sep)) {
              issue(where, 'ready asset resolves outside the asset root through a symlink');
              return;
            }
            const actual = readImageMetadata(realFile, entry.mime);
            if (actual.width !== entry.width) issue(where, 'width does not match image file (' + actual.width + ')');
            if (actual.height !== entry.height) issue(where, 'height does not match image file (' + actual.height + ')');
            if (actual.alpha !== entry.alpha) issue(where, 'alpha does not match image file (' + actual.alpha + ')');
          } catch (error) {
            issue(where, 'cannot inspect image: ' + error.message);
          }
        }
      }
    }
  }

  if (!isPlainObject(manifest)) return { valid: false, errors: ['manifest: must be an object'] };
  if (manifest.schemaVersion !== 1) issue('manifest', 'schemaVersion must be 1');
  if (!isPlainObject(manifest.characters)) issue('manifest', 'characters must be an object');
  if (!isPlainObject(manifest.backgrounds)) issue('manifest', 'backgrounds must be an object');

  if (isPlainObject(manifest.characters)) {
    for (const [characterId, character] of Object.entries(manifest.characters)) {
      const where = 'characters.' + characterId;
      if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(characterId)) issue(where, 'character ID must be lowercase kebab-case');
      if (!isPlainObject(character)) {
        issue(where, 'must be an object');
        continue;
      }
      if (!isPlainObject(character.expressions)) {
        issue(where + '.expressions', 'must be an object');
        continue;
      }
      for (const [expressionId, entry] of Object.entries(character.expressions)) {
        const expressionWhere = where + '.expressions.' + expressionId;
        if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(expressionId)) issue(expressionWhere, 'expression ID must be lowercase kebab-case');
        validateEntry(entry, expressionWhere);
      }
    }
  }

  if (isPlainObject(manifest.backgrounds)) {
    for (const [backgroundId, entry] of Object.entries(manifest.backgrounds)) {
      const where = 'backgrounds.' + backgroundId;
      if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(backgroundId)) issue(where, 'background ID must be lowercase kebab-case');
      validateEntry(entry, where);
    }
  }

  return { valid: errors.length === 0, errors };
}

function main(argv) {
  const manifestPath = path.resolve(argv[2] || 'assets/story-assets.json');
  const assetRoot = path.resolve(argv[3] || 'assets');
  let manifest;
  try {
    manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
  } catch (error) {
    process.stderr.write('Story asset manifest: ' + error.message + '\n');
    process.exitCode = 1;
    return;
  }

  const result = validateStoryAssetManifest(manifest, assetRoot);
  if (!result.valid) {
    process.stderr.write(result.errors.map(error => '- ' + error).join('\n') + '\n');
    process.exitCode = 1;
    return;
  }
  process.stdout.write('Story asset manifest is valid.\n');
}

module.exports = { validateStoryAssetManifest, readImageMetadata };
if (require.main === module) main(process.argv);
