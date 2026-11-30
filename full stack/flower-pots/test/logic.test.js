const { describe, test } = require('node:test');
const assert = require('node:assert/strict');
const { isFull, summarize, validateNewPot, validateUpdate, ValidationError } = require('../src/logic');

describe('isFull', () => {
  test('is true when level equals capacity', () => {
    assert.equal(isFull({ level: 4, capacity: 4 }), true);
  });
  test('is false when level is below capacity', () => {
    assert.equal(isFull({ level: 3.5, capacity: 4 }), false);
  });
  test('is false for an empty pot', () => {
    assert.equal(isFull({ level: 0, capacity: 4 }), false);
  });
});

describe('summarize', () => {
  test('reports allFull only when every pot is full', () => {
    const s = summarize([
      { name: 'A', level: 2, capacity: 2 },
      { name: 'B', level: 5, capacity: 5 },
    ]);
    assert.deepEqual(s, { total: 2, full: 2, allFull: true, notFull: [] });
  });

  test('lists the pots that still need filling', () => {
    const s = summarize([
      { name: 'A', level: 2, capacity: 2 },
      { name: 'B', level: 1, capacity: 5 },
      { name: 'C', level: 0, capacity: 3 },
    ]);
    assert.deepEqual(s, { total: 3, full: 1, allFull: false, notFull: ['B', 'C'] });
  });

  test('no pots is not "all full"', () => {
    assert.deepEqual(summarize([]), { total: 0, full: 0, allFull: false, notFull: [] });
  });
});

describe('validateNewPot', () => {
  test('accepts a valid pot and trims the name', () => {
    assert.deepEqual(validateNewPot({ name: '  Basil ', capacity: 4 }), { name: 'Basil', capacity: 4, level: 0 });
  });

  test('accepts a starting level up to capacity', () => {
    assert.equal(validateNewPot({ name: 'Mint', capacity: 3, level: 3 }).level, 3);
  });

  for (const [label, body] of [
    ['missing name', { capacity: 4 }],
    ['blank name', { name: '   ', capacity: 4 }],
    ['name over 40 characters', { name: 'x'.repeat(41), capacity: 4 }],
    ['non-string name', { name: 42, capacity: 4 }],
    ['missing capacity', { name: 'A' }],
    ['zero capacity', { name: 'A', capacity: 0 }],
    ['negative capacity', { name: 'A', capacity: -1 }],
    ['capacity above 1000', { name: 'A', capacity: 1001 }],
    ['string capacity', { name: 'A', capacity: '4' }],
    ['NaN capacity', { name: 'A', capacity: NaN }],
    ['level above capacity', { name: 'A', capacity: 2, level: 3 }],
    ['negative level', { name: 'A', capacity: 2, level: -1 }],
  ]) {
    test(`rejects ${label}`, () => {
      assert.throws(() => validateNewPot(body), ValidationError);
    });
  }
});

describe('validateUpdate', () => {
  test('accepts an absolute level', () => {
    assert.deepEqual(validateUpdate({ level: 2 }), { level: 2 });
  });
  test('accepts a relative delta', () => {
    assert.deepEqual(validateUpdate({ delta: -1 }), { delta: -1 });
  });
  test('accepts a level of 0', () => {
    assert.deepEqual(validateUpdate({ level: 0 }), { level: 0 });
  });
  test('rejects an empty body', () => {
    assert.throws(() => validateUpdate({}), ValidationError);
  });
  test('rejects non-numeric values', () => {
    assert.throws(() => validateUpdate({ level: 'full' }), ValidationError);
  });
});
