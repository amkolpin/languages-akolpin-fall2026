// Tests ONLY LEVEL_PATTERN. Run alone with: npm run test:rule:level
const { describe, test } = require('node:test');
const assert = require('node:assert/strict');
const { LEVEL_PATTERN } = require('../../public/rules');
const { checkPattern } = require('../../test-support/check');

describe(`LEVEL_PATTERN ${LEVEL_PATTERN}`, () => {
  checkPattern(LEVEL_PATTERN, {
    accept: ['0', '0.0', '0.00', '0.5', '4', '3.5', '999.99', '1000', '1000.00'],
    reject: ['', '-1', '-0', '1000.01', '1001', '1e3', '.5', '4.', '01', '00', '4.555', ' 0', '0 ', 'x'],
  });

  test('accepts every value from 0.00 to 1000.00 in steps of 0.01', () => {
    for (let cents = 0; cents <= 100000; cents++) {
      const text = (cents / 100).toFixed(2);
      assert.equal(LEVEL_PATTERN.test(text), true, text);
    }
  });
});
