# Are the pots full?

A small full stack app that tracks a set of flower pots and tells you whether they are all full.

- **Frontend:** plain HTML, CSS and JavaScript (`public/`)
- **Backend:** Node.js HTTP server with a REST API (`src/`)
- **Database:** PostgreSQL (the `pg` driver is the only dependency)
- **CI:** GitHub Actions runs every test against a real Postgres on each push and pull request

## Run it locally

Requires Node 20 or newer and Docker (for Postgres).

```bash
docker compose up -d        # Postgres on :5432, plus a separate flowerpots_test database
npm install
npm start                   # http://localhost:3000
```

The server creates the `pots` table on startup. To use a different database, set `DATABASE_URL`
(default: `postgres://postgres:postgres@localhost:5432/flowerpots`).

## Run the tests

```bash
npm run test:unit           # logic and HTTP validation, no database needed
DATABASE_URL=postgres://postgres:postgres@localhost:5432/flowerpots_test npm test
```

The integration tests wipe the `pots` table, so they refuse to run unless the database name ends in
`_test`. Without `DATABASE_URL` they are skipped and the other tests still run.

## API

| Method | Path | Body | Result |
| --- | --- | --- | --- |
| GET | `/api/pots` | | `{ pots, summary }` |
| POST | `/api/pots` | `{ name, capacity, level? }` | 201 and the updated list |
| PATCH | `/api/pots/:id` | `{ level }` or `{ delta }` | updated list (levels are clamped to 0 to capacity) |
| DELETE | `/api/pots/:id` | | updated list |
| GET | `/api/health` | | `{ ok: true }` once the database responds |

`summary` is `{ total, full, allFull, notFull: [names] }`. A pot is full when `level >= capacity`.

## Validation

All rules are regular expressions in [`public/rules.js`](public/rules.js). The browser loads that file
for instant form feedback, and the server `require`s the same file, so the two cannot disagree.
The server always re-checks, because browser checks are easy to bypass.

| Field | Regex | Accepts | Rejects |
| --- | --- | --- | --- |
| Name | `/^[\p{L}\p{N}][\p{L}\p{M}\p{N} .,'’&()-]{0,39}$/u` | `Basil`, `Mom's mint`, `Café ficus`, `日本の鉢` | `<script>`, `a;b`, quotes, slashes, tabs, line breaks, zero-width and right-to-left override characters |
| Name (accents) | `/\p{M}{4,}/u` | | four or more stacked accent marks |
| Capacity | `/^(?=[0.]*[1-9])(?:1000(?:\.0{1,2})?\|(?:[1-9]\d{0,2}\|0)(?:\.\d{1,2})?)$/` | `4`, `0.5`, `999.99`, `1000` | `0`, `-1`, `1e3`, `1000.01`, `4.`, `.5`, `007`, `4.555` |
| Level | same as capacity, without the lookahead | `0`, `3.5` | `-1`, `1e3`, `01` |
| Level change | `/^-?(?:0\|[1-9]\d{0,3})(?:\.\d{1,2})?$/` | `1`, `-1`, `0.25` | `1e5`, `+1`, `10000`, `1.234` |
| Pot id in the URL | `/^\/api\/pots\/([1-9]\d{0,9})$/` | `/api/pots/12` | `/api/pots/007`, `/api/pots/-1`, ids longer than 10 digits |

How the rules are applied:

- **Allow-lists, not block-lists.** The name pattern lists what is permitted rather than trying to
  spot attacks, so unknown tricks fail by default.
- **Names are normalised first:** trimmed, accents composed (`e` plus a combining accent becomes `é`),
  and runs of spaces collapsed to one.
- **Numbers are checked as text.** A JSON number is converted to a string before matching, so `1e21`,
  `1e-7` and `0.30000000000000004` are rejected like typed-in values.
- **Regexes are not the SQL injection defence.** Every query is parameterised (`$1`, `$2`), which is what
  makes injection impossible. The regexes shrink what can be stored at all, and the browser escapes
  names before showing them, which covers cross-site scripting. Apostrophes are allowed on purpose
  (`O'Brien's mint`) and are safe because of the parameterised queries.

### Testing one expression on its own

Every expression has its own test file and npm script, and the files share nothing except the
expression under test, so you can run, break and fix one without touching the others.

| Expression | What it checks | Run |
| --- | --- | --- |
| `NAME_PATTERN` | pot name characters and length | `npm run test:rule:name` |
| `STACKED_MARKS` | four or more accent marks in a row | `npm run test:rule:stacked-marks` |
| `CAPACITY_PATTERN` | capacity, 0.01 to 1000 | `npm run test:rule:capacity` |
| `LEVEL_PATTERN` | level, 0 to 1000 | `npm run test:rule:level` |
| `DELTA_PATTERN` | change of level, ±9999.99 | `npm run test:rule:delta` |
| `ID_ROUTE_PATTERN` | `/api/pots/<id>` URLs | `npm run test:rule:route-id` |
| helpers (`normalizeName`, `nameError`, `capacityError`) | cleanup and messages built on the patterns | `npm run test:rule:helpers` |
| server validators | how `validateNewPot` and `validateUpdate` use the patterns | `npm run test:rule:server-checks` |

`npm run test:rules` runs all of them. None of these need a database.

To try your own values against one expression without writing a test:

```bash
npm run try -- --list                                   # show the expressions
npm run try -- name "Basil" "<script>" "Mom's mint"
npm run try -- capacity 4 0 1e3
npm run try -- stacked-marks 'a\u0301\u0301\u0301\u0301' --escapes   # --escapes lets you type \u200B, \n, \t
printf '/api/pots/12\n/api/pots/007\n' | npm run try -- route-id    # or pipe in one value per line
```

Each value prints as accepted or rejected, and the exit code is 1 if anything was rejected. For
`name` it also shows the result of the full check after normalising, because the raw expression
alone rejects a leading space that normalising would have trimmed. For `stacked-marks` a match
means the name is rejected, and the tool reports it that way.

## Continuous testing

`.github/workflows/ci.yml` runs on every push to `main` and on every pull request:

1. Starts a `postgres:16` service container and waits for it to be healthy.
2. Runs on Node 20 and 22.
3. Runs each regex test file in its own process, with an error annotation on whichever expression broke.
4. Runs the unit and validation tests, then the full suite including the Postgres integration tests.
5. Boots the real server and checks `/api/health` and the home page.

After your first `npm install`, commit `package-lock.json`, then change the install step to `npm ci`
and add `cache: npm` to the `setup-node` step for faster, reproducible builds.

To block merges on failing tests, enable branch protection on `main` in the repository settings and
require the **Test (Node 20)** and **Test (Node 22)** checks.
