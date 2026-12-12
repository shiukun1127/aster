'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { inspectImage, validateGeneratedFiles } = require('../scripts/validate-generated-assets.cjs');

function pngFixture(width, height, colorType) {
  const buffer = Buffer.alloc(45);
  Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]).copy(buffer, 0);
  buffer.writeUInt32BE(13, 8);
  buffer.write('IHDR', 12, 'ascii');
  buffer.writeUInt32BE(width, 16);
  buffer.writeUInt32BE(height, 20);
  buffer[24] = 8;
  buffer[25] = colorType;
  buffer.writeUInt32BE(0, 33);
  buffer.write('IEND', 37, 'ascii');
  return buffer;
}

test('PNG inspection reads pixel dimensions and alpha-channel metadata', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'aster-image-'));
  try {
    const file = path.join(root, 'sample.png');
    fs.writeFileSync(file, pngFixture(320, 480, 6));
    assert.deepEqual(inspectImage(file, 'png'), {
      format: 'png', width: 320, height: 480, hasTransparency: true
    });
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test('binary validation rejects incorrect dimensions and missing transparency', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'aster-image-'));
  try {
    fs.mkdirSync(path.join(root, 'assets'));
    fs.writeFileSync(path.join(root, 'assets/portrait.png'), pngFixture(320, 480, 2));
    const manifest = {
      assets: [{
        id: 'portrait', status: 'generated',
        output: { path: 'assets/portrait.png', format: 'png', width: 320, height: 512, alpha: 'required' }
      }]
    };
    const errors = validateGeneratedFiles(manifest, root);
    assert.ok(errors.some(error => error.includes('dimensions are 320x480')));
    assert.ok(errors.some(error => error.includes('requires transparency')));
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test('planned assets may be absent, but generated assets may not', () => {
  const manifest = {
    assets: [{
      id: 'not-created-yet', status: 'planned',
      output: { path: 'assets/future.png', format: 'png', width: 64, height: 64, alpha: 'optional' }
    }]
  };
  assert.deepEqual(validateGeneratedFiles(manifest, '/tmp/aster-empty-root'), []);
  manifest.assets[0].status = 'generated';
  assert.ok(validateGeneratedFiles(manifest, '/tmp/aster-empty-root').some(error => error.includes('expected generated file is missing')));
});

test('binary validation blocks paths that escape the asset root', () => {
  const manifest = {
    assets: [{
      id: 'escape', status: 'generated',
      output: { path: '../outside.png', format: 'png', width: 1, height: 1, alpha: 'optional' }
    }]
  };
  assert.ok(validateGeneratedFiles(manifest, '/tmp/aster-root').some(error => error.includes('unsafe output path')));
});
