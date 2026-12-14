const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { validateStoryAssetManifest } = require('../scripts/validate-story-assets.cjs');

function makePng(width, height, colorType = 6) {
  const bytes = Buffer.alloc(33);
  Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]).copy(bytes, 0);
  bytes.writeUInt32BE(13, 8);
  bytes.write('IHDR', 12, 'ascii');
  bytes.writeUInt32BE(width, 16);
  bytes.writeUInt32BE(height, 20);
  bytes[24] = 8;
  bytes[25] = colorType;
  return bytes;
}

function setup() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'aster-story-assets-'));
  fs.mkdirSync(path.join(root, 'characters', 'lilia', 'expressions'), { recursive: true });
  fs.writeFileSync(path.join(root, 'characters', 'lilia', 'expressions', 'neutral.png'), makePng(307, 304, 6));
  const manifest = {
    schemaVersion: 1,
    characters: {
      lilia: {
        expressions: {
          neutral: {
            src: 'characters/lilia/expressions/neutral.png',
            mime: 'image/png',
            width: 307,
            height: 304,
            alpha: true,
            status: 'ready',
            sourceAttachmentId: '47039df2-ce3e-4690-babc-cde0da247d36'
          },
          happy: {
            src: 'characters/lilia/expressions/happy.webp',
            mime: 'image/webp',
            width: 307,
            height: 304,
            alpha: false,
            status: 'planned'
          }
        }
      }
    },
    backgrounds: {}
  };
  return { root, manifest };
}

test('valid ready PNG and planned WebP entries pass without loading planned files', () => {
  const { root, manifest } = setup();
  try {
    const result = validateStoryAssetManifest(manifest, root);
    assert.equal(result.valid, true, result.errors.join('\\n'));
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test('ready entry fails when the local file is missing', () => {
  const { root, manifest } = setup();
  try {
    manifest.characters.lilia.expressions.neutral.src = 'characters/lilia/expressions/missing.png';
    const result = validateStoryAssetManifest(manifest, root);
    assert.equal(result.valid, false);
    assert.match(result.errors.join(' '), /does not exist/);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test('validator detects incorrect dimensions and alpha metadata from PNG bytes', () => {
  const { root, manifest } = setup();
  try {
    manifest.characters.lilia.expressions.neutral.width = 999;
    manifest.characters.lilia.expressions.neutral.alpha = false;
    const result = validateStoryAssetManifest(manifest, root);
    assert.match(result.errors.join(' '), /width does not match/);
    assert.match(result.errors.join(' '), /alpha does not match/);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test('remote URLs, absolute paths, and traversal paths are rejected', () => {
  const { root, manifest } = setup();
  try {
    const entry = manifest.characters.lilia.expressions.neutral;
    for (const src of ['https://example.com/a.png', '/tmp/a.png', '../outside.png']) {
      entry.src = src;
      const result = validateStoryAssetManifest(manifest, root);
      assert.match(result.errors.join(' '), /repository-local relative path/);
    }
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test('duplicate paths and unsupported extensions are rejected', () => {
  const { root, manifest } = setup();
  try {
    manifest.backgrounds = {
      duplicate: { ...manifest.characters.lilia.expressions.neutral },
      unsupported: { ...manifest.characters.lilia.expressions.happy, src: 'backgrounds/scene.jpg', mime: 'image/jpeg' }
    };
    const result = validateStoryAssetManifest(manifest, root);
    assert.match(result.errors.join(' '), /src is duplicated/);
    assert.match(result.errors.join(' '), /extension must be .png or .webp/);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test('invalid identifiers, metadata, and schema version are rejected', () => {
  const { root, manifest } = setup();
  try {
    manifest.schemaVersion = 2;
    manifest.characters['Lilia!'] = { expressions: { 'Big Smile': {} } };
    manifest.characters.lilia.expressions.neutral.height = 0;
    const result = validateStoryAssetManifest(manifest, root);
    assert.match(result.errors.join(' '), /schemaVersion must be 1/);
    assert.match(result.errors.join(' '), /lowercase kebab-case/);
    assert.match(result.errors.join(' '), /height must be a positive integer/);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test('ready asset requires provenance and actual PNG signature', () => {
  const { root, manifest } = setup();
  try {
    delete manifest.characters.lilia.expressions.neutral.sourceAttachmentId;
    fs.writeFileSync(path.join(root, 'characters/lilia/expressions/neutral.png'), Buffer.from('not an image'));
    const result = validateStoryAssetManifest(manifest, root);
    assert.match(result.errors.join(' '), /require sourceAttachmentId/);
    assert.match(result.errors.join(' '), /Invalid or truncated PNG/);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test('PNG transparency is detected from tRNS for palette and truecolor images', () => {
  const { root, manifest } = setup();
  try {
    const base = makePng(307, 304, 3);
    const transparency = Buffer.alloc(13);
    transparency.writeUInt32BE(1, 0);
    transparency.write('tRNS', 4, 'ascii');
    transparency[8] = 0;
    const image = Buffer.concat([base, transparency]);
    fs.writeFileSync(path.join(root, 'characters/lilia/expressions/neutral.png'), image);
    // setup() starts with alpha=true; this fixture must declare opaque so
    // the detected tRNS transparency produces the intended mismatch.
    manifest.characters.lilia.expressions.neutral.alpha = false;
    const result = validateStoryAssetManifest(manifest, root);
    assert.match(result.errors.join(' '), /alpha does not match image file \\(true\\)/);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test('ready assets cannot escape the asset root through a symlink', () => {
  const { root, manifest } = setup();
  const outside = fs.mkdtempSync(path.join(os.tmpdir(), 'aster-story-outside-'));
  try {
    fs.writeFileSync(path.join(outside, 'outside.png'), makePng(307, 304, 6));
    const linkPath = path.join(root, 'characters', 'lilia', 'expressions', 'linked.png');
    fs.symlinkSync(path.join(outside, 'outside.png'), linkPath);
    const entry = manifest.characters.lilia.expressions.neutral;
    entry.src = 'characters/lilia/expressions/linked.png';
    const result = validateStoryAssetManifest(manifest, root);
    assert.match(result.errors.join(' '), /outside the asset root through a symlink/);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
    fs.rmSync(outside, { recursive: true, force: true });
  }
});
