const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');

function extractFunction(name, nextName) {
  const start = html.indexOf('function ' + name + '(');
  const end = html.indexOf('\nfunction ' + nextName + '(', start);
  assert.ok(start >= 0 && end > start, 'expected pure helper ' + name);
  return html.slice(start, end);
}

const normalizeCurriculumRefs = vm.runInNewContext(
  extractFunction('normalizeCurriculumRefs', 'resolveCurriculumRef') + '; normalizeCurriculumRefs'
);
const resolveCurriculumRef = vm.runInNewContext(
  extractFunction('resolveCurriculumRef', 'recordCurriculumRefsFromPicker') + '; resolveCurriculumRef'
);

test('legacy records without curriculum references remain unlinked', () => {
  assert.equal(normalizeCurriculumRefs(undefined, []).length, 0);
  assert.equal(normalizeCurriculumRefs(null, []).length, 0);
});

test('multiple unit references are retained without creating time allocations', () => {
  const refs = [
    { curriculumId: 'book-a', unitId: 'unit-1', curriculumName: 'Book A', unitName: 'Unit 1' },
    { curriculumId: 'book-a', unitId: 'unit-2', curriculumName: 'Book A', unitName: 'Unit 2' }
  ];
  const result = normalizeCurriculumRefs(refs, []);
  assert.equal(result.length, 2);
  assert.equal(result[0].curriculumId, 'book-a');
  assert.equal(result[0].unitId, 'unit-1');
  assert.equal(result[1].curriculumId, 'book-a');
  assert.equal(result[1].unitId, 'unit-2');
  assert.ok(result.every(x => !Object.hasOwn(x, 'minutes')));
});

test('duplicate and malformed references are removed by stable curriculum/unit IDs', () => {
  const refs = [
    { curriculumId: 'book-a', unitId: 'unit-1', unitName: 'One' },
    { curriculumId: 'book-a', unitId: 'unit-1', unitName: 'Duplicate' },
    { curriculumId: '', unitId: 'unit-2' },
    { curriculumId: 'book-a', unitId: 42 }
  ];
  const result = normalizeCurriculumRefs(refs, []);
  assert.equal(result.length, 1);
  assert.equal(result[0].unitName, 'One');
});

test('renamed curriculum and unit labels resolve through stable IDs', () => {
  const curricula = [{
    id: 'book-a',
    name: 'Renamed Book',
    units: [{ id: 'unit-1', name: 'Renamed Unit' }]
  }];
  const refs = normalizeCurriculumRefs([
    { curriculumId: 'book-a', unitId: 'unit-1', curriculumName: 'Old Book', unitName: 'Old Unit' }
  ], curricula);
  assert.equal(refs[0].curriculumName, 'Renamed Book');
  assert.equal(refs[0].unitName, 'Renamed Unit');
  assert.equal(resolveCurriculumRef(refs[0], curricula).deleted, false);
});

test('deleted curriculum references retain their historical labels', () => {
  const original = [{
    curriculumId: 'book-gone',
    unitId: 'unit-gone',
    curriculumName: 'Old Textbook',
    unitName: 'Chapter 4'
  }];
  const normalized = normalizeCurriculumRefs(original, []);
  const resolved = resolveCurriculumRef(normalized[0], []);
  assert.equal(resolved.deleted, true);
  assert.equal(resolved.curriculumName, 'Old Textbook');
  assert.equal(resolved.unitName, 'Chapter 4');
  assert.equal(normalized[0].curriculumId, 'book-gone');
  assert.equal(normalized[0].unitId, 'unit-gone');
});

test('a deleted reference resolves again if the same stable IDs are restored', () => {
  const ref = normalizeCurriculumRefs([{
    curriculumId: 'book-a', unitId: 'unit-1',
    curriculumName: 'Saved Book', unitName: 'Saved Unit'
  }], [])[0];
  const restored = resolveCurriculumRef(ref, [{
    id: 'book-a', name: 'Restored Book',
    units: [{ id: 'unit-1', name: 'Restored Unit' }]
  }]);
  assert.equal(restored.deleted, false);
  assert.equal(restored.curriculumName, 'Restored Book');
  assert.equal(restored.unitName, 'Restored Unit');
});

test('record form persists selected references and curriculum deletion preserves record payloads', () => {
  assert.match(html, /curriculumRefs:recordCurriculumRefsFromPicker\(\)/);
  assert.match(html, /function deleteCurriculum\(id\)[\s\S]*?学習記録と復習履歴の単元参照は残してあるよ/);
  assert.match(html, /function recordCurriculumUnit\(courseId,unitId\)/);
  assert.match(html, /function curriculumUnitRecordMarkup\(courseId,unitId(?:,snapshot)?\)/);
});

test('curriculum references survive the existing JSON backup serialization shape', () => {
  const record = {
    id: 'record-1',
    minutes: 45,
    curriculumRefs: [{ curriculumId: 'book-a', unitId: 'unit-1', curriculumName: 'Book A', unitName: 'Unit 1' }]
  };
  const restored = JSON.parse(JSON.stringify({ records: [record] }));
  assert.deepEqual(restored.records[0].curriculumRefs, record.curriculumRefs);
});

test('references do not depend on curriculum or unit array positions', () => {
  const before = [{ id: 'book-a', name: 'Book A', units: [
    { id: 'unit-1', name: 'First' }, { id: 'unit-2', name: 'Second' }
  ] }];
  const refs = normalizeCurriculumRefs([
    { curriculumId: 'book-a', unitId: 'unit-2', curriculumName: 'Book A', unitName: 'Second' }
  ], before);
  const after = [{ id: 'book-a', name: 'Book A', units: [
    { id: 'unit-2', name: 'Second' }, { id: 'unit-1', name: 'First' }
  ] }];
  assert.equal(resolveCurriculumRef(refs[0], after).unitId, 'unit-2');
  assert.equal(resolveCurriculumRef(refs[0], after).unitName, 'Second');
});

test('free-text study content is never used to infer curriculum references', () => {
  const record = { content: 'Book A Chapter 3', minutes: 60 };
  assert.equal(normalizeCurriculumRefs(record.curriculumRefs, [
    { id: 'book-a', name: 'Book A', units: [{ id: 'chapter-3', name: 'Chapter 3' }] }
  ]).length, 0);
});

test('failed record persistence restores the complete prior record array', () => {
  assert.match(html, /let previousRecords=db\.records\.slice\(\)[\s\S]*?if\(!save\(\)\)\{db\.records=previousRecords/);
  assert.match(html, /curriculumRefs:recordCurriculumRefsFromPicker\(\)/);
});

const isValidCurriculumRefs = vm.runInNewContext(
  extractFunction('isValidCurriculumRefs', 'recordCurriculumRefsFromPicker') + '; isValidCurriculumRefs'
);

test('backup validation accepts optional stable references including archived units', () => {
  assert.equal(isValidCurriculumRefs([]), true);
  assert.equal(isValidCurriculumRefs([{
    curriculumId: 'deleted-book', unitId: 'deleted-unit',
    curriculumName: 'Archived Book', unitName: 'Archived Unit'
  }]), true);
  assert.equal(isValidCurriculumRefs(undefined), false);
});

test('backup validation rejects malformed or duplicate curriculum references', () => {
  assert.equal(isValidCurriculumRefs([{ curriculumId: 'book-a', unitId: 'unit-1' }, { curriculumId: 'book-a', unitId: 'unit-1' }]), false);
  assert.equal(isValidCurriculumRefs([{ curriculumId: '', unitId: 'unit-1' }]), false);
  assert.equal(isValidCurriculumRefs([{ curriculumId: 'book-a', unitId: 'unit-1', unitName: 42 }]), false);
});

test('backup import validation delegates optional record references to the pure validator', () => {
  assert.match(html, /r\.curriculumRefs!==undefined&&!isValidCurriculumRefs\(r\.curriculumRefs\)/);
});
