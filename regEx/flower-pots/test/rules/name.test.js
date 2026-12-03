// Tests ONLY NAME_PATTERN. Run alone with: npm run test:rule:name
const { describe, test } = require('node:test');
const assert = require('node:assert/strict');
const { NAME_PATTERN } = require('../../public/rules');
const { checkPattern } = require('../../test-support/check');

describe(`NAME_PATTERN ${NAME_PATTERN}`, () => {
  checkPattern(NAME_PATTERN, {
    accept: [
      'Basil', 'A', '7 herbs', 'Pot-2', "Mom's mint", 'Jane’s rose', 'Tomato (cherry)', 'R&D pot',
      'Aloe vera.', 'Café ficus', 'Ñandú', '日本の鉢', 'Zoë, the 2nd',
    ],
    reject: [
      '', ' ', '-leading', "'quote", '.dot', ' leading space',
      '<script>', 'a<b', 'a>b', 'a"b', 'a`b', 'semi;colon', 'a\\b', 'a/b', 'a=b', 'a%b', 'a|b', 'a{b}', 'a[b]',
      'new\nline', 'carriage\rreturn', 'tab\there', 'nul\u0000byte',
      'zero\u200Bwidth', 'rtl\u202Eoverride', 'nbsp\u00A0space', 'joiner\u200Dhere',
      '🌸',
    ],
  });

  test('accepts exactly 40 characters and rejects 41', () => {
    assert.equal(NAME_PATTERN.test('x'.repeat(40)), true);
    assert.equal(NAME_PATTERN.test('x'.repeat(41)), false);
  });

  test('counts characters, not bytes or UTF-16 units', () => {
    assert.equal(NAME_PATTERN.test('日'.repeat(40)), true);
    assert.equal(NAME_PATTERN.test('日'.repeat(41)), false);
  });

  test('is anchored: bad characters at the start, middle or end all fail', () => {
    for (const bad of ['<Basil', 'Ba<sil', 'Basil<']) assert.equal(NAME_PATTERN.test(bad), false, bad);
  });
});
