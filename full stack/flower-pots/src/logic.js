// Pure functions: no database, no HTTP. Easy to unit test.

const MAX_NAME_LENGTH = 40;
const MAX_CAPACITY = 1000;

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

function validateNewPot(body) {
  const name = typeof body.name === 'string' ? body.name.trim() : '';
  if (name.length < 1 || name.length > MAX_NAME_LENGTH) {
    throw new ValidationError(`Name must be 1 to ${MAX_NAME_LENGTH} characters.`);
  }
  const { capacity } = body;
  if (!isNumber(capacity) || capacity <= 0 || capacity > MAX_CAPACITY) {
    throw new ValidationError(`Capacity must be a number greater than 0 and at most ${MAX_CAPACITY}.`);
  }
  const level = body.level === undefined ? 0 : body.level;
  if (!isNumber(level) || level < 0 || level > capacity) {
    throw new ValidationError('Level must be a number between 0 and the pot capacity.');
  }
  return { name, capacity, level };
}

// A pot update is either an absolute "level" or a relative "delta".
function validateUpdate(body) {
  if (isNumber(body.level)) return { level: body.level };
  if (isNumber(body.delta)) return { delta: body.delta };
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
