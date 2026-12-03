// Shared helper for the per-expression tests. It lives outside test/ on purpose:
// Node's test runner treats every .js file inside a test/ folder as a test file.
const { test } = require('node:test');
const assert = require('node:assert/strict');

// Registers one test per value: `accept` values must match, `reject` values must not.
function checkPattern(pattern, { accept = [], reject = [] }) {
  for (const value of accept) {
    test(`accepts ${JSON.stringify(value)}`, () => assert.equal(pattern.test(value), true));
  }
  for (const value of reject) {
    test(`rejects ${JSON.stringify(value)}`, () => assert.equal(pattern.test(value), false));
  }
}

module.exports = { checkPattern };
