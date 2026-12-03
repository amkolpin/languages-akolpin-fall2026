// Tests ONLY CAPACITY_PATTERN. Run alone with: npm run test:rule:capacity
const { describe, test } = require('node:test');
const assert = require('node:assert/strict');
const { CAPACITY_PATTERN } = require('../../public/rules');
const { checkPattern } = require('../../test-support/check');

describe(`CAPACITY_PATTERN ${CAPACITY_PATTERN}`, () => {
  checkPattern(CAPACITY_PATTERN, {
    accept: ['4', '0.5', '0.01', '0.50', '12.5', '999', '999.99', '1000', '1000.0', '1000.00', '10', '100'],
    reject: [
      '', '0', '0.0', '0.00', '-1', '-0.5', '+1', '1000.01', '1001', '1e3', '1E3', '4.', '.5', ' 4', '4 ', '4\n',
      '00.5', '007', '4.555', 'abc', '1,5', '1 000', '0x10', 'Infinity', 'NaN', '4\u200B',
    ],
  });

  test('accepts every value from 0.01 to 1000.00 in steps of 0.01', () => {
    for (let cents = 1; cents <= 100000; cents++) {
      const text = (cents / 100).toFixed(2);
      assert.equal(CAPACITY_PATTERN.test(text), true, text);
    }
  });

  test('rejects everything just above 1000', () => {
    for (let cents = 100001; cents <= 100200; cents++) {
      const text = (cents / 100).toFixed(2);
      assert.equal(CAPACITY_PATTERN.test(text), false, text);
    }
  });
});
