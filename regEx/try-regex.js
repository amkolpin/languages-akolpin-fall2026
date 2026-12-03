#!/usr/bin/env node
// Try values against ONE expression from public/rules.js.
//
//   node scripts/try-regex.js --list
//   node scripts/try-regex.js name "Basil" "<script>" "Mom's mint"
//   node scripts/try-regex.js capacity 4 0 1e3 --escapes
//   printf 'a\nb\n' | node scripts/try-regex.js name        (one value per line)
//
// Exit code: 0 if every value was accepted, 1 if any was rejected, 2 for a usage error.
const rules = require('../public/rules');

const EXPRESSIONS = {
  name: {
    pattern: rules.NAME_PATTERN,
    matchMeans: 'accepted',
    about: 'a pot name, tested as typed (the full check also normalises it first)',
  },
  'stacked-marks': {
    pattern: rules.STACKED_MARKS,
    matchMeans: 'rejected',
    about: 'four or more accent marks in a row (a match means the name is rejected)',
  },
  capacity: { pattern: rules.CAPACITY_PATTERN, matchMeans: 'accepted', about: 'capacity in cups, as text' },
  level: { pattern: rules.LEVEL_PATTERN, matchMeans: 'accepted', about: 'current level in cups, as text' },
  delta: { pattern: rules.DELTA_PATTERN, matchMeans: 'accepted', about: 'a change of level, as text' },
  'route-id': { pattern: rules.ID_ROUTE_PATTERN, matchMeans: 'accepted', about: 'a request path such as /api/pots/12' },
};

// Lets you type invisible characters: \u200B, \u{1F338}, \n, \r, \t and \\ (only with --escapes).
const unescape = (s) =>
  s.replace(/\\u\{([0-9a-fA-F]+)\}|\\u([0-9a-fA-F]{4})|\\([nrt\\])/g, (_, long, short, simple) => {
    if (long || short) return String.fromCodePoint(parseInt(long || short, 16));
    return { n: '\n', r: '\r', t: '\t', '\\': '\\' }[simple];
  });

function usage(code) {
  const out = code === 0 ? console.log : console.error;
  out('Usage: node scripts/try-regex.js <expression> [values...] [--escapes]');
  out('       node scripts/try-regex.js --list\n');
  out('Expressions:');
  for (const [name, e] of Object.entries(EXPRESSIONS)) out(`  ${name.padEnd(14)} ${e.about}`);
  process.exit(code);
}

function run(name, values) {
  const { pattern, matchMeans } = EXPRESSIONS[name];
  console.log(`${name}: ${pattern}\n`);
  let rejected = 0;
  for (const value of values) {
    const matched = pattern.test(value);
    const accepted = matchMeans === 'accepted' ? matched : !matched;
    if (!accepted) rejected++;
    console.log(`${accepted ? '✓ accepted' : '✗ rejected'}  ${JSON.stringify(value)}`);
    if (name === 'name') {
      const normalised = rules.normalizeName(value);
      const problem = rules.nameError(normalised);
      console.log(`             full check on ${JSON.stringify(normalised)}: ${problem || 'ok'}`);
    }
  }
  process.exit(rejected ? 1 : 0);
}

const args = process.argv.slice(2);
const escapes = args.includes('--escapes');
const positional = args.filter((a) => !a.startsWith('--'));

if (args.includes('--help') || args.includes('--list')) usage(0);
const [name, ...values] = positional;
if (!name) usage(2);
if (!EXPRESSIONS[name]) {
  console.error(`Unknown expression "${name}".\n`);
  usage(2);
}

const prepare = (list) => (escapes ? list.map(unescape) : list);

if (values.length) {
  run(name, prepare(values));
} else if (!process.stdin.isTTY) {
  let input = '';
  process.stdin.setEncoding('utf8');
  process.stdin.on('data', (chunk) => (input += chunk));
  process.stdin.on('end', () => run(name, prepare(input.split('\n').filter((line) => line !== ''))));
} else {
  console.error(`Give at least one value to test against "${name}".\n`);
  usage(2);
}
