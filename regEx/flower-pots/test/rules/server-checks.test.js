// Tests how the server's validators use the expressions (no database needed).
// Run alone with: npm run test:rule:server-checks
const { describe, test } = require('node:test');
const assert = require('node:assert/strict');
const { validateNewPot, validateUpdate, ValidationError } = require('../../src/logic');

describe('validateNewPot / validateUpdate', () => {
  test('rejects JSON numbers whose text form fails the pattern', () => {
    for (const capacity of [0.1 + 0.2, 1e21, 1e-7, 1000.01, 0, -1]) {
      assert.throws(() => validateNewPot({ name: 'A', capacity }), ValidationError, String(capacity));
    }
  });
  test('rejects an injection-style name', () => {
    assert.throws(() => validateNewPot({ name: "x'); DROP TABLE pots;--", capacity: 2 }), /^ValidationError: Name|Name/);
  });
  test('rejects markup in a name', () => {
    assert.throws(() => validateNewPot({ name: '<img src=x onerror=alert(1)>', capacity: 2 }), ValidationError);
  });
  test('stores the normalised name', () => {
    assert.equal(validateNewPot({ name: '  Sweet   basil ', capacity: 2 }).name, 'Sweet basil');
  });
  test('rejects a starting level above capacity', () => {
    assert.throws(() => validateNewPot({ name: 'A', capacity: 2, level: 3 }), ValidationError);
  });
  test('rejects out-of-range or malformed updates', () => {
    for (const body of [{ delta: 1e9 }, { delta: 1e-7 }, { level: 1e21 }, { level: -1 }, { level: '2' }, {}]) {
      assert.throws(() => validateUpdate(body), ValidationError, JSON.stringify(body));
    }
  });
  test('accepts valid updates', () => {
    assert.deepEqual(validateUpdate({ level: 0 }), { level: 0 });
    assert.deepEqual(validateUpdate({ delta: -0.25 }), { delta: -0.25 });
  });
});
