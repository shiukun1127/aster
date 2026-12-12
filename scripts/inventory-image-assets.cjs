'use strict';

const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

const ROOT = path.join(__dirname, '..');
const IMAGE_URL = /https:\/\/github\.com\/user-attachments\/assets\/[0-9a-f-]+/g;
const SCAN_ROOTS = ['index.html', 'sw.js', 'js', 'css'];
const TEXT_EXTENSIONS = new Set(['.html', '.js', '.cjs', '.mjs', '.css']);

function extractReferences(fileContents) {
  const byUrl = new Map();
  for (const [file, content] of Object.entries(fileContents)) {
    const lines = String(content).split(/\r?\n/);
    lines.forEach((line, index) => {
      IMAGE_URL.lastIndex = 0;
      for (const match of line.matchAll(IMAGE_URL)) {
        const url = match[0];
        if (!byUrl.has(url)) byUrl.set(url, []);
        byUrl.get(url).push({
          file: file.split(path.sep).join('/'),
          line: index + 1,
          context: line.trim().slice(0, 240)
        });
      }
    });
  }
  return [...byUrl.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([url, references]) => ({
    id: 'external-' + crypto.createHash('sha256').update(url).digest('hex').slice(0, 12),
    source: url,
    occurrenceCount: references.length,
    references
  }));
}

function collectFiles(entry, output = {}) {
  const absolute = path.join(ROOT, entry);
  if (!fs.existsSync(absolute)) return output;
  const stat = fs.statSync(absolute);
  if (stat.isDirectory()) {
    for (const name of fs.readdirSync(absolute).sort()) {
      if (name === 'node_modules' || name === '.git') continue;
      collectFiles(path.join(entry, name), output);
    }
  } else if (TEXT_EXTENSIONS.has(path.extname(entry)) && stat.size <= 2_000_000) {
    output[entry] = fs.readFileSync(absolute, 'utf8');
  }
  return output;
}

function buildInventory(rootEntries = SCAN_ROOTS) {
  const files = {};
  for (const entry of rootEntries) collectFiles(entry, files);
  const assets = extractReferences(files);
  return {
    schemaVersion: 1,
    status: 'inventory-only',
    scannedFiles: Object.keys(files).sort(),
    uniqueAssetCount: assets.length,
    occurrenceCount: assets.reduce((sum, asset) => sum + asset.occurrenceCount, 0),
    assets
  };
}

if (require.main === module) {
  process.stdout.write(JSON.stringify(buildInventory(), null, 2) + '\n');
}

module.exports = { extractReferences, buildInventory };
