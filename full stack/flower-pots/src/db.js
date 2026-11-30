const { Pool } = require('pg');

const DEFAULT_URL = 'postgres://postgres:postgres@localhost:5432/flowerpots';

function createPool(connectionString = process.env.DATABASE_URL || DEFAULT_URL) {
  return new Pool({ connectionString });
}

// Constraints live in the database too, so bad data can never be stored
// even if a code path forgets to validate.
const SCHEMA = `
  CREATE TABLE IF NOT EXISTS pots (
    id         SERIAL PRIMARY KEY,
    name       TEXT NOT NULL CHECK (char_length(name) BETWEEN 1 AND 40),
    capacity   DOUBLE PRECISION NOT NULL CHECK (capacity > 0 AND capacity <= 1000),
    level      DOUBLE PRECISION NOT NULL DEFAULT 0 CHECK (level >= 0),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    CHECK (level <= capacity)
  );
`;

async function migrate(pool) {
  await pool.query(SCHEMA);
}

module.exports = { createPool, migrate };
