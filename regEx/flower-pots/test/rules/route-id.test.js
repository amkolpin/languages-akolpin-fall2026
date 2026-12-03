// Tests ONLY ID_ROUTE_PATTERN. Run alone with: npm run test:rule:route-id
const { describe, test } = require('node:test');
const assert = require('node:assert/strict');
const { ID_ROUTE_PATTERN } = require('../../public/rules');
const { checkPattern } = require('../../test-support/check');

describe(`ID_ROUTE_PATTERN ${ID_ROUTE_PATTERN}`, () => {
  checkPattern(ID_ROUTE_PATTERN, {
    accept: ['/api/pots/1', '/api/pots/12', '/api/pots/2147483647', '/api/pots/9999999999'],
    reject: [
      '/api/pots', '/api/pots/', '/api/pots/0', '/api/pots/007', '/api/pots/-1', '/api/pots/1.5',
      '/api/pots/abc', '/api/pots/1/extra', '/api/pots/12345678901', '/api/pots/1%20', '/api/pots/ 1',
      '/api/pots/1;DROP', '/API/pots/1', '/api/pot/1', 'api/pots/1', '/x/api/pots/1',
    ],
  });

  test('captures the id as group 1', () => {
    assert.equal('/api/pots/42'.match(ID_ROUTE_PATTERN)[1], '42');
  });

  test('accepts every id from 1 to 20000', () => {
    for (let id = 1; id <= 20000; id++) assert.equal(ID_ROUTE_PATTERN.test(`/api/pots/${id}`), true, String(id));
  });

  test('allows up to 10 digits; the server separately caps ids at the Postgres integer limit', () => {
    // 9999999999 passes the regex but is larger than 2147483647, which app.js turns into a 404.
    assert.equal(ID_ROUTE_PATTERN.test('/api/pots/9999999999'), true);
  });
});
