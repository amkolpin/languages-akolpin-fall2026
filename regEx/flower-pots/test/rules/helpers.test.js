// Tests the helper functions that sit on top of the expressions:
// normalizeName, nameError and capacityError. Run alone with: npm run test:rule:helpers
const { describe, test } = require('node:test');
const assert = require('node:assert/strict');
const { normalizeName, nameError, capacityError } = require('../../public/rules');

describe('normalizeName', () => {
  test('trims both ends', () => assert.equal(normalizeName('  Basil  '), 'Basil'));
  test('collapses runs of spaces', () => assert.equal(normalizeName('Sweet    basil'), 'Sweet basil'));
  test('composes accents into single characters', () => assert.equal(normalizeName('Cafe\u0301'), 'Café'));
  test('leaves other characters alone', () => assert.equal(normalizeName("O'Brien <b>"), "O'Brien <b>"));
});

describe('nameError', () => {
  test('returns an empty string for good names', () => {
    for (const ok of ['Basil', "Mom's mint", 'Café ficus', 'x'.repeat(40)]) assert.equal(nameError(ok), '', ok);
  });
  test('says a name is required', () => assert.equal(nameError(''), 'Name is required.'));
  test('reports length first', () => assert.match(nameError('x'.repeat(41)), /40 characters or fewer/));
  test('reports stacked accents', () => assert.match(nameError('a' + '\u0301'.repeat(5)), /accent marks/));
  test('lists what is allowed for bad characters', () => assert.match(nameError('<b>'), /letters, numbers, spaces/));
  test('every message starts with "Name"', () => {
    for (const bad of ['', '<b>', 'x'.repeat(41), 'a' + '\u0301'.repeat(5)]) assert.match(nameError(bad), /^Name/);
  });
  test('a decomposed accent is fine once normalised', () => {
    assert.equal(nameError(normalizeName('Cafe\u0301 ficus')), '');
  });
});

describe('capacityError', () => {
  test('returns an empty string for good values', () => {
    for (const ok of ['4', '0.5', '1000']) assert.equal(capacityError(ok), '', ok);
  });
  test('returns a message starting with "Capacity" for bad values', () => {
    for (const bad of ['', '0', '-1', '1e3', '1001']) assert.match(capacityError(bad), /^Capacity/, bad);
  });
});
