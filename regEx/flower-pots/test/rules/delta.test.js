// Tests ONLY DELTA_PATTERN. Run alone with: npm run test:rule:delta
const { describe, test } = require('node:test');
const assert = require('node:assert/strict');
const { DELTA_PATTERN } = require('../../public/rules');
const { checkPattern } = require('../../test-support/check');

describe(`DELTA_PATTERN ${DELTA_PATTERN}`, () => {
  checkPattern(DELTA_PATTERN, {
    accept: ['0', '1', '-1', '0.5', '-0.5', '-0.25', '10', '-10', '9999', '-9999', '9999.99', '-9999.99'],
    reject: ['', '-', '--1', '+1', '10000', '-10000', '1e5', '1.234', '.5', '1.', '01', '-01', ' 1', '1 ', '1,5', 'x'],
  });

  test('accepts every whole number from -9999 to 9999', () => {
    for (let n = -9999; n <= 9999; n++) assert.equal(DELTA_PATTERN.test(String(n)), true, String(n));
  });
});
