'use strict';

const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.join(__dirname, '..');
const MANIFEST = path.join(ROOT, 'docs/asset-pipeline/asset-specs.json');
const PNG_SIGNATURE = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);

function inspectPng(buffer) {
  if (buffer.length < 26 || !buffer.subarray(0, 8).equals(PNG_SIGNATURE) || buffer.toString('ascii', 12, 16) !== 'IHDR') {
    throw new Error('invalid PNG signature or IHDR');
  }
  const width = buffer.readUInt32BE(16);
  const height = buffer.readUInt32BE(20);
  const colorType = buffer[25];
  let hasTransparency = colorType === 4 || colorType === 6;
  let offset = 8;
  while (offset + 12 <= buffer.length) {
    const length = buffer.readUInt32BE(offset);
    const type = buffer.toString('ascii', offset + 4, offset + 8);
    if (type === 'tRNS') hasTransparency = true;
    if (type === 'IEND') break;
    offset += 12 + length;
  }
  return { format: 'png', width, height, hasTransparency };
}

function inspectWebp(buffer) {
  if (buffer.length < 30 || buffer.toString('ascii', 0, 4) !== 'RIFF' || buffer.toString('ascii', 8, 12) !== 'WEBP') {
    throw new Error('invalid WebP RIFF container');
  }
  const chunk = buffer.toString('ascii', 12, 16);
  if (chunk === 'VP8X' && buffer.length >= 30) {
    return {
      format: 'webp',
      width: 1 + buffer.readUIntLE(24, 3),
      height: 1 + buffer.readUIntLE(27, 3),
      hasTransparency: (buffer[20] & 0x10) !== 0
    };
  }
  if (chunk === 'VP8L' && buffer.length >= 25 && buffer[20] === 0x2f) {
    const b1 = buffer[21], b2 = buffer[22], b3 = buffer[23], b4 = buffer[24];
    return {
      format: 'webp',
      width: 1 + b1 + ((b2 & 0x3f) << 8),
      height: 1 + ((b2 >> 6) | (b3 << 2) | ((b4 & 0x0f) << 10)),
      hasTransparency: (b4 & 0x10) !== 0
    };
  }
  if (chunk === 'VP8 ' && buffer.length >= 30) {
    if (buffer[23] !== 0x9d || buffer[24] !== 0x01 || buffer[25] !== 0x2a) throw new Error('invalid lossy WebP frame header');
    return {
      format: 'webp',
      width: buffer.readUInt16LE(26) & 0x3fff,
      height: buffer.readUInt16LE(28) & 0x3fff,
      hasTransparency: false
    };
  }
  throw new Error('unsupported or incomplete WebP chunk; use VP8, VP8L, or VP8X');
}

function inspectSvg(buffer) {
  const source = buffer.toString('utf8');
  const tag = source.match(/<svg\b([^>]*)>/i);
  if (!tag) throw new Error('invalid SVG root element');
  const attrs = tag[1];
  const width = attrs.match(/\bwidth=["']([0-9.]+)(?:px)?["']/i);
  const height = attrs.match(/\bheight=["']([0-9.]+)(?:px)?["']/i);
  const viewBox = attrs.match(/\bviewBox=["']\s*[-0-9.]+[ ,]+[-0-9.]+[ ,]+([0-9.]+)[ ,]+([0-9.]+)\s*["']/i);
  const w = width ? Number(width[1]) : viewBox ? Number(viewBox[1]) : NaN;
  const h = height ? Number(height[1]) : viewBox ? Number(viewBox[2]) : NaN;
  return { format: 'svg', width: w, height: h, hasTransparency: null };
}

function inspectImage(filePath, format) {
  const buffer = fs.readFileSync(filePath);
  if (format === 'png') return inspectPng(buffer);
  if (format === 'webp') return inspectWebp(buffer);
  if (format === 'svg') return inspectSvg(buffer);
  throw new Error('unsupported format: ' + format);
}

function validateGeneratedFiles(manifest, root = ROOT) {
  const errors = [];
  if (!manifest || !Array.isArray(manifest.assets)) return ['manifest.assets must be an array'];
  for (const [index, asset] of manifest.assets.entries()) {
    if (!asset || !asset.output || typeof asset.output.path !== 'string') continue;
    const relative = asset.output.path;
    if (relative.split(/[\\/]/).includes('..') || path.isAbsolute(relative)) {
      errors.push('assets[' + index + '] has an unsafe output path');
      continue;
    }
    const fullPath = path.resolve(root, relative);
    if (!fullPath.startsWith(path.resolve(root) + path.sep)) {
      errors.push('assets[' + index + '] resolves outside repository root');
      continue;
    }
    if (!fs.existsSync(fullPath)) {
      if (asset.status === 'planned' || asset.status === 'rejected') continue;
      errors.push('assets[' + index + '] expected generated file is missing: ' + relative);
      continue;
    }
    let actual;
    try {
      actual = inspectImage(fullPath, asset.output.format);
    } catch (error) {
      errors.push('assets[' + index + '] ' + relative + ': ' + error.message);
      continue;
    }
    if (actual.width !== asset.output.width || actual.height !== asset.output.height) {
      errors.push('assets[' + index + '] dimensions are ' + actual.width + 'x' + actual.height +
        ', expected ' + asset.output.width + 'x' + asset.output.height);
    }
    if (actual.format !== asset.output.format) {
      errors.push('assets[' + index + '] detected format does not match declared format');
    }
    if (actual.hasTransparency === null && asset.output.alpha !== 'optional') {
      errors.push('assets[' + index + '] SVG alpha cannot be certified automatically; declare alpha optional and review manually');
    } else if (asset.output.alpha === 'required' && actual.hasTransparency !== true) {
      errors.push('assets[' + index + '] requires transparency but file has no alpha channel');
    } else if (asset.output.alpha === 'forbidden' && actual.hasTransparency === true) {
      errors.push('assets[' + index + '] forbids transparency but file has an alpha channel');
    }
  }
  return errors;
}

function main() {
  let manifest;
  try {
    manifest = JSON.parse(fs.readFileSync(MANIFEST, 'utf8'));
  } catch (error) {
    process.stderr.write('Unable to read asset manifest: ' + error.message + '\n');
    process.exitCode = 1;
    return;
  }
  const errors = validateGeneratedFiles(manifest);
  if (errors.length) {
    process.stderr.write(errors.map(error => '- ' + error).join('\n') + '\n');
    process.exitCode = 1;
    return;
  }
  process.stdout.write('Generated asset files match declared technical requirements.\n');
}

if (require.main === module) main();
module.exports = { inspectImage, validateGeneratedFiles };
