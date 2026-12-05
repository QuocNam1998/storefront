# 0008. Postgres on Neon through Vercel, reached with plain SQL

- **Status:** accepted
- **Date:** 2026-11-28
- **Raised by:** integrate-real-service

## Context

The catalog, stock, carts and orders move from the browser and a bundled file to a database on the server (integrate-real-service R1). Thy wants to start free and be able to leave the host later by changing a setting, not code (R2). Local development, unit tests, browser tests and CI each need their own database, and none of them may touch production. Admin pages and shopper accounts will build on whatever is chosen here.

The spec settled the host as Neon through Vercel. Its free limits, checked 2026-11-28 on Neon's FAQ ([free plan limits](https://neon.com/faqs/free-plan-limits-and-quotas)): 100 CU-hours of compute per project per month, 1 GB of storage per project, 5 GB of network transfer per month, 10 branches per project. Compute scales to zero after 5 idle minutes and can't be kept awake on Free. Running out of compute or transfer suspends the database until next month. Going over 1 GB makes writes fail.

Against the store: the catalog is 24 products and 32 packs, a few kilobytes. A demo order is about 1 kB, so 1 GB holds about a million orders. Demo traffic keeps the compute awake for minutes a day, and at 0.25 CU (the smallest size) 100 CU-hours is 400 awake hours a month. The real cost of Free is the cold start: the first visit after 5 idle minutes waits roughly half a second to a second for the database to wake up ([decision 0010](0010-wait-300-ms-then-stream-page-data.md) covers what the shopper sees).

## Decision

- **Neon Postgres, added to the Vercel project from the Vercel Marketplace.** The integration sets `DATABASE_URL` (pooled, through Neon's PgBouncer) and `DATABASE_URL_UNPOOLED` on the Vercel project. Preview branching is turned on, so each preview deployment gets its own copy of the database, not production's.
- **One setting.** The store reads only `DATABASE_URL`. Moving host means pointing it at another Postgres database and running the migrations there.
- **Standard Postgres only.** No Neon-specific driver or extension. The client is [`postgres`](https://github.com/porsager/postgres) (postgres.js): one small dependency, tagged-template SQL that's parameterised by default, and transactions. It speaks the normal Postgres protocol over TCP, so the same code runs against Neon, local Postgres and CI.
- **Plain SQL migrations.** Numbered files in `db/migrations/` (`0001_…sql`, `0002_…sql`), applied in order by a short script, `db/db.mjs`, that records what it applied in a `schema_migrations` table. The starting catalog is itself a migration, so a new database (production included) ends up holding it with no separate step. Vercel's build runs `pnpm db:migrate` before `pnpm build`, using `DATABASE_URL_UNPOOLED` when it's set.
- **A database per environment.**
  - Local: Postgres 17 in Docker (`compose.yaml`), on port 5433, with `storefront_dev` for `pnpm dev` and `storefront_test` for tests. `DATABASE_URL` for development lives in the git-ignored `.env.local`.
  - CI: a Postgres 17 service container on the same port and database names.
  - Tests always use `storefront_test`. The script's `reset` command, which drops everything and reruns the migrations, refuses any database that isn't on `localhost`, so a stray production address can't be wiped.
  - The production address exists only in Vercel's settings.

## Alternatives considered

- **Neon's serverless driver (`@neondatabase/serverless`):** faster first query from a cold function, over HTTP. It only talks to Neon (or a WebSocket proxy in front of Postgres), so local, CI and a future host would need extra parts. That breaks R2.
- **An ORM or query builder (Prisma, Drizzle, Kysely):** typed queries and generated migrations. For a schema this size, plain SQL is short and readable, and an ORM is a large dependency plus its own migration format to learn. A later feature can add one with a new decision if the queries grow.
- **A migration tool (node-pg-migrate, postgres-shift, drizzle-kit):** the runner needed here is about 30 lines.
- **Supabase or Vercel Postgres:** Supabase's free projects pause after a week idle, and bring auth and storage the spec doesn't ask for yet. Vercel Postgres is now Neon through the marketplace anyway.
- **PGlite (Postgres in WebAssembly) for tests:** no Docker needed, but it has its own client API, so tests wouldn't exercise the real driver.

## Consequences

- Running tests locally needs Docker running (`docker compose up -d` once). `pnpm check` fails clearly if the database isn't there.
- The first visit after 5 idle minutes is slow. That's accepted for the demo (spec non-goal: no speed limit). A paid plan can keep the database awake.
- If demo traffic ever uses up the free compute, the store shows its error page until the next month.
- Every schema change from now on is a new numbered file in `db/migrations/`. Old migrations are never edited once they've run in production.
- Vercel's build now needs the database reachable. A failed migration fails the deploy rather than shipping code that doesn't match the schema.
