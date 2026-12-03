// Integration tests: real HTTP server + real Postgres.
// Set DATABASE_URL to a database whose name ends in "_test" (the tests wipe the pots table).
const { describe, test, before, beforeEach, after } = require('node:test');
const assert = require('node:assert/strict');
const { createPool, migrate } = require('../src/db');
const { createApp } = require('../src/app');

const url = process.env.DATABASE_URL;
const skip = !url
  ? 'DATABASE_URL is not set'
  : !/_test(\?.*)?$/.test(url)
    ? 'DATABASE_URL must point at a database whose name ends in _test'
    : false;

describe('pots API (Postgres)', { skip }, () => {
  let pool;
  let server;
  let base;

  before(async () => {
    pool = createPool(url);
    await migrate(pool);
    server = createApp(pool);
    await new Promise((resolve) => server.listen(0, resolve));
    base = `http://localhost:${server.address().port}`;
  });

  beforeEach(async () => {
    await pool.query('TRUNCATE pots RESTART IDENTITY');
  });

  after(async () => {
    await new Promise((resolve) => server.close(resolve));
    await pool.end();
  });

  const call = async (path, method = 'GET', body) => {
    const res = await fetch(base + path, {
      method,
      headers: { 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    return { status: res.status, body: await res.json() };
  };

  test('health check reaches the database', async () => {
    const { status, body } = await call('/api/health');
    assert.equal(status, 200);
    assert.deepEqual(body, { ok: true });
  });

  test('starts empty and is not "all full"', async () => {
    const { status, body } = await call('/api/pots');
    assert.equal(status, 200);
    assert.deepEqual(body.pots, []);
    assert.equal(body.summary.allFull, false);
  });

  test('creates a pot and persists it', async () => {
    const created = await call('/api/pots', 'POST', { name: 'Basil', capacity: 4 });
    assert.equal(created.status, 201);
    assert.equal(created.body.pots.length, 1);

    const listed = await call('/api/pots');
    assert.equal(listed.body.pots[0].name, 'Basil');
    assert.equal(listed.body.pots[0].level, 0);
    assert.equal(listed.body.pots[0].isFull, false);
  });

  test('a pot becomes full when filled to capacity', async () => {
    await call('/api/pots', 'POST', { name: 'Mint', capacity: 3 });
    const { body } = await call('/api/pots/1', 'PATCH', { level: 3 });
    assert.equal(body.pots[0].isFull, true);
    assert.equal(body.summary.allFull, true);
  });

  test('summary lists the pots that still need filling', async () => {
    await call('/api/pots', 'POST', { name: 'Basil', capacity: 2, level: 2 });
    await call('/api/pots', 'POST', { name: 'Mint', capacity: 3 });
    const { body } = await call('/api/pots');
    assert.deepEqual(body.summary, { total: 2, full: 1, allFull: false, notFull: ['Mint'] });
  });

  test('delta changes are clamped between 0 and capacity', async () => {
    await call('/api/pots', 'POST', { name: 'Fern', capacity: 2 });
    let res = await call('/api/pots/1', 'PATCH', { delta: 10 });
    assert.equal(res.body.pots[0].level, 2);
    res = await call('/api/pots/1', 'PATCH', { delta: -10 });
    assert.equal(res.body.pots[0].level, 0);
  });

  test('absolute levels are clamped too', async () => {
    await call('/api/pots', 'POST', { name: 'Fern', capacity: 2 });
    const res = await call('/api/pots/1', 'PATCH', { level: 50 });
    assert.equal(res.body.pots[0].level, 2);
  });

  test('concurrent +1 updates never overfill a pot', async () => {
    await call('/api/pots', 'POST', { name: 'Aloe', capacity: 5 });
    await Promise.all(Array.from({ length: 12 }, () => call('/api/pots/1', 'PATCH', { delta: 1 })));
    const { body } = await call('/api/pots');
    assert.equal(body.pots[0].level, 5);
  });

  test('deletes a pot', async () => {
    await call('/api/pots', 'POST', { name: 'Basil', capacity: 4 });
    const res = await call('/api/pots/1', 'DELETE');
    assert.equal(res.status, 200);
    assert.deepEqual(res.body.pots, []);
  });

  test('returns 404 for a pot that does not exist', async () => {
    assert.equal((await call('/api/pots/42', 'PATCH', { delta: 1 })).status, 404);
    assert.equal((await call('/api/pots/42', 'DELETE')).status, 404);
  });

  test('the database itself refuses an overfilled pot', async () => {
    await assert.rejects(pool.query("INSERT INTO pots (name, capacity, level) VALUES ('Bad', 2, 3)"), /check/i);
  });

  test('rejects an injection-style name with 400 and stores nothing', async () => {
    const res = await call('/api/pots', 'POST', { name: "Robert'); DROP TABLE pots;--", capacity: 2 });
    assert.equal(res.status, 400);
    assert.deepEqual((await call('/api/pots')).body.pots, []);
  });

  test('a name containing an apostrophe is stored verbatim (queries are parameterised)', async () => {
    await call('/api/pots', 'POST', { name: "O'Brien's mint", capacity: 2 });
    const { body } = await call('/api/pots');
    assert.equal(body.pots[0].name, "O'Brien's mint");
  });
});
