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

## Continuous testing

`.github/workflows/ci.yml` runs on every push to `main` and on every pull request:

1. Starts a `postgres:16` service container and waits for it to be healthy.
2. Runs on Node 20 and 22.
3. Runs the unit and validation tests, then the full suite including the Postgres integration tests.
4. Boots the real server and checks `/api/health` and the home page.

After your first `npm install`, commit `package-lock.json`, then change the install step to `npm ci`
and add `cache: npm` to the `setup-node` step for faster, reproducible builds.

To block merges on failing tests, enable branch protection on `main` in the repository settings and
require the **Test (Node 20)** and **Test (Node 22)** checks.
