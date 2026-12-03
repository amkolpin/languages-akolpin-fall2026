const http = require('http');
const fs = require('fs');
const path = require('path');
const { ID_ROUTE_PATTERN } = require('../public/rules');
const { isFull, summarize, validateNewPot, validateUpdate, ValidationError } = require('./logic');

const PUBLIC_DIR = path.join(__dirname, '..', 'public');
const MAX_INT4 = 2147483647;
const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.svg': 'image/svg+xml',
};

const toPot = (row) => ({
  id: row.id,
  name: row.name,
  capacity: row.capacity,
  level: row.level,
  isFull: isFull(row),
});

function sendJson(res, status, body) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify(body));
}

function readJson(req) {
  return new Promise((resolve, reject) => {
    let raw = '';
    req.on('data', (chunk) => {
      raw += chunk;
      if (raw.length > 10_000) {
        reject(new ValidationError('Request body is too large.'));
        req.destroy();
      }
    });
    req.on('end', () => {
      if (!raw) return resolve({});
      try {
        const parsed = JSON.parse(raw);
        if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) throw new Error();
        resolve(parsed);
      } catch {
        reject(new ValidationError('Request body must be a JSON object.'));
      }
    });
    req.on('error', reject);
  });
}

function createApp(pool) {
  async function listPayload() {
    const { rows } = await pool.query('SELECT id, name, capacity, level FROM pots ORDER BY id');
    const pots = rows.map(toPot);
    return { pots, summary: summarize(pots) };
  }

  async function handleApi(req, res, url) {
    if (url === '/api/health' && req.method === 'GET') {
      await pool.query('SELECT 1');
      return sendJson(res, 200, { ok: true });
    }

    if (url === '/api/pots' && req.method === 'GET') {
      return sendJson(res, 200, await listPayload());
    }

    if (url === '/api/pots' && req.method === 'POST') {
      const { name, capacity, level } = validateNewPot(await readJson(req));
      await pool.query('INSERT INTO pots (name, capacity, level) VALUES ($1, $2, $3)', [name, capacity, level]);
      return sendJson(res, 201, await listPayload());
    }

    const match = url.match(ID_ROUTE_PATTERN);
    if (match) {
      const id = Number(match[1]);
      if (!Number.isSafeInteger(id) || id > MAX_INT4) return sendJson(res, 404, { error: 'Pot not found.' });

      if (req.method === 'PATCH') {
        const update = validateUpdate(await readJson(req));
        // Clamping happens in SQL so concurrent updates cannot overfill a pot.
        const { rowCount } = 'level' in update
          ? await pool.query('UPDATE pots SET level = LEAST(capacity, GREATEST(0, $1::float8)) WHERE id = $2', [update.level, id])
          : await pool.query('UPDATE pots SET level = LEAST(capacity, GREATEST(0, level + $1::float8)) WHERE id = $2', [update.delta, id]);
        if (rowCount === 0) return sendJson(res, 404, { error: 'Pot not found.' });
        return sendJson(res, 200, await listPayload());
      }

      if (req.method === 'DELETE') {
        const { rowCount } = await pool.query('DELETE FROM pots WHERE id = $1', [id]);
        if (rowCount === 0) return sendJson(res, 404, { error: 'Pot not found.' });
        return sendJson(res, 200, await listPayload());
      }
    }

    sendJson(res, 404, { error: 'Not found.' });
  }

  function serveStatic(req, res, url) {
    if (req.method !== 'GET') {
      res.writeHead(405);
      return res.end();
    }
    let rel;
    try {
      rel = url === '/' ? 'index.html' : decodeURIComponent(url.slice(1));
    } catch {
      res.writeHead(400);
      return res.end();
    }
    const file = path.resolve(PUBLIC_DIR, rel);
    if (!file.startsWith(PUBLIC_DIR + path.sep)) {
      res.writeHead(403);
      return res.end();
    }
    fs.readFile(file, (err, buf) => {
      if (err) {
        res.writeHead(404);
        return res.end('Not found');
      }
      res.writeHead(200, { 'Content-Type': MIME[path.extname(file)] || 'application/octet-stream' });
      res.end(buf);
    });
  }

  return http.createServer(async (req, res) => {
    const url = req.url.split('?')[0];
    if (!url.startsWith('/api/')) return serveStatic(req, res, url);
    try {
      await handleApi(req, res, url);
    } catch (err) {
      if (err instanceof ValidationError) return sendJson(res, err.status, { error: err.message });
      console.error(err);
      sendJson(res, 500, { error: 'Something went wrong on the server.' });
    }
  });
}

module.exports = { createApp };
