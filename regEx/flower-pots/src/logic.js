// Pure functions: no database, no HTTP. Easy to unit test.
// The regexes live in public/rules.js so the browser form uses exactly the same rules.
const {
  NAME_MAX,
  LEVEL_PATTERN,
  DELTA_PATTERN,
  normalizeName,
  nameError,
  capacityError,
} = require('../public/rules');

const MAX_NAME_LENGTH = NAME_MAX;
const MAX_CAPACITY = 1000;
const LEVEL_MESSAGE = 'Level must be a number from 0 to the pot capacity, with at most 2 decimal places.';

class ValidationError extends Error {
  constructor(message) {
    super(message);
    this.status = 400;
  }
}

const isFull = (pot) => pot.level >= pot.capacity;

function summarize(pots) {
  const notFull = pots.filter((p) => !isFull(p)).map((p) => p.name);
  return {
    total: pots.length,
    full: pots.length - notFull.length,
    allFull: pots.length > 0 && notFull.length === 0,
    notFull,
  };
}

const isNumber = (n) => typeof n === 'number' && Number.isFinite(n);

// JSON numbers are checked through their string form, so values like 1e21, 1e-7 or
// 0.30000000000000004 fail the same patterns a typed-in value would.
function validateNewPot(body) {
  const name = typeof body.name === 'string' ? normalizeName(body.name) : '';
  const nameProblem = nameError(name);
  if (nameProblem) throw new ValidationError(nameProblem);

  const { capacity } = body;
  const capacityProblem = isNumber(capacity) ? capacityError(String(capacity)) : 'Capacity must be a number.';
  if (capacityProblem) throw new ValidationError(capacityProblem);

  const level = body.level === undefined ? 0 : body.level;
  if (!isNumber(level) || !LEVEL_PATTERN.test(String(level)) || level > capacity) {
    throw new ValidationError(LEVEL_MESSAGE);
  }
  return { name, capacity, level };
}

// A pot update is either an absolute "level" or a relative "delta".
function validateUpdate(body) {
  if (body.level !== undefined) {
    if (isNumber(body.level) && LEVEL_PATTERN.test(String(body.level))) return { level: body.level };
    throw new ValidationError(LEVEL_MESSAGE);
  }
  if (body.delta !== undefined) {
    if (isNumber(body.delta) && DELTA_PATTERN.test(String(body.delta))) return { delta: body.delta };
    throw new ValidationError('Delta must be a number from -9999.99 to 9999.99 with at most 2 decimal places.');
  }
  throw new ValidationError('Send "level" or "delta" as a number.');
}

module.exports = {
  isFull,
  summarize,
  validateNewPot,
  validateUpdate,
  ValidationError,
  MAX_NAME_LENGTH,
  MAX_CAPACITY,
};
