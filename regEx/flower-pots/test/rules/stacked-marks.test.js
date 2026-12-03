// Tests ONLY STACKED_MARKS. Run alone with: npm run test:rule:stacked-marks
// For this expression a MATCH means the name is rejected.
const { describe, test } = require('node:test');
const assert = require('node:assert/strict');
const { STACKED_MARKS } = require('../../public/rules');

const marks = (n) => '\u0301'.repeat(n); // combining acute accent

describe(`STACKED_MARKS ${STACKED_MARKS}`, () => {
  test('does not match plain text', () => {
    for (const ok of ['Basil', 'Café', '日本の鉢', '']) assert.equal(STACKED_MARKS.test(ok), false, ok);
  });
  test('does not match one to three marks in a row', () => {
    for (const n of [1, 2, 3]) assert.equal(STACKED_MARKS.test('a' + marks(n)), false, `${n} marks`);
  });
  test('matches four or more marks in a row', () => {
    for (const n of [4, 5, 20]) assert.equal(STACKED_MARKS.test('a' + marks(n)), true, `${n} marks`);
  });
  test('matches anywhere in the text', () => {
    assert.equal(STACKED_MARKS.test('Ba' + marks(4) + 'sil'), true);
  });
  test('marks separated by letters do not add up', () => {
    assert.equal(STACKED_MARKS.test(('a' + marks(2)).repeat(5)), false);
  });
});
