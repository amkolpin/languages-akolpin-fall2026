// These tests exercise the HTTP layer with a pool that fails if it is ever used,
// proving that bad requests are rejected before they reach the database.
const { describe, test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { createApp } = require('../src/app');

const noDbPool = {
  query() {
    throw new Error('The database must not be touched for invalid requests.');
  },
};

let server;
let base;

before(async () => {
  server = createApp(noDbPool);
  await new Promise((resolve) => server.listen(0, resolve));
  base = `http://localhost:${server.address().port}`;
});

after(() => new Promise((resolve) => server.close(resolve)));

const send = (path, method, body, raw) =>
  fetch(base + path, {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: raw ?? (body === undefined ? undefined : JSON.stringify(body)),
  });

describe('request validation', () => {
  test('POST /api/pots rejects a blank name', async () => {
    const res = await send('/api/pots', 'POST', { name: ' ', capacity: 4 });
    assert.equal(res.status, 400);
    assert.match((await res.json()).error, /Name/);
  });

  test('POST /api/pots rejects markup in the name', async () => {
    const res = await send('/api/pots', 'POST', { name: '<img src=x onerror=alert(1)>', capacity: 4 });
    assert.equal(res.status, 400);
    assert.match((await res.json()).error, /^Name/);
  });

  test('POST /api/pots rejects exponent and over-precise capacities', async () => {
    for (const capacity of [1e21, 0.1 + 0.2, 1000.5]) {
      const res = await send('/api/pots', 'POST', { name: 'Basil', capacity });
      assert.equal(res.status, 400, String(capacity));
    }
  });

  test('ids with leading zeros or signs never match a route', async () => {
    for (const id of ['007', '-1', '1.5', '0']) {
      const res = await send(`/api/pots/${id}`, 'DELETE');
      assert.equal(res.status, 404, id);
    }
  });

  test('POST /api/pots rejects a bad capacity', async () => {
    const res = await send('/api/pots', 'POST', { name: 'Basil', capacity: -2 });
    assert.equal(res.status, 400);
    assert.match((await res.json()).error, /Capacity/);
  });

  test('POST /api/pots rejects malformed JSON', async () => {
    const res = await send('/api/pots', 'POST', undefined, '{not json');
    assert.equal(res.status, 400);
  });

  test('PATCH rejects a body with no level or delta', async () => {
    const res = await send('/api/pots/1', 'PATCH', {});
    assert.equal(res.status, 400);
  });

  test('ids too large for Postgres return 404 without a query', async () => {
    const res = await send('/api/pots/99999999999999999999', 'DELETE');
    assert.equal(res.status, 404);
  });

  test('unknown API routes return 404', async () => {
    const res = await send('/api/nope', 'GET');
    assert.equal(res.status, 404);
  });
});

describe('static files', () => {
  test('serves the page at /', async () => {
    const res = await fetch(base + '/');
    assert.equal(res.status, 200);
    assert.match(res.headers.get('content-type'), /text\/html/);
    assert.match(await res.text(), /Are the pots full\?/);
  });

  test('serves the stylesheet and script', async () => {
    for (const [path, type] of [['/style.css', /text\/css/], ['/app.js', /javascript/], ['/rules.js', /javascript/]]) {
      const res = await fetch(base + path);
      assert.equal(res.status, 200);
      assert.match(res.headers.get('content-type'), type);
    }
  });

  test('blocks path traversal', async () => {
    const res = await fetch(base + '/..%2fpackage.json');
    assert.equal(res.status, 403);
  });
});
