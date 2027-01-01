import { readdirSync, readFileSync } from 'node:fs'
import path from 'node:path'
import postgres from 'postgres'

const migrations = path.join(import.meta.dirname, 'migrations')

export const TEST_DATABASE_URL = 'postgres://postgres:postgres@localhost:5433/storefront_test'

/** The admin password both test runners give the store (implement-admin-feature R2). */
export const TEST_ADMIN_PASSWORD = 'mat-khau-thu-nghiem-cua-thy'

/**
 * Applies, in file name order, every migration in `db/migrations/` the database hasn't recorded yet, each in its own
 * transaction. One named in `leaveOut` waits for the next call.
 */
export async function migrate(url, leaveOut) {
  const sql = postgres(url, { onnotice: false, max: 1 })
  try {
    await sql`create table if not exists schema_migrations (name text primary key, applied_at timestamptz not null default now())`
    const applied = new Set((await sql`select name from schema_migrations`).map((row) => row.name))
    const pending = readdirSync(migrations).filter((name) => name.endsWith('.sql') && name !== leaveOut && !applied.has(name)).sort()
    for (const name of pending) {
      await sql.begin(async (tx) => {
        await tx.unsafe(readFileSync(path.join(migrations, name), 'utf8'))
        await tx`insert into schema_migrations (name) values (${name})`
      })
      console.log(`Applied ${name}`)
    }
  } finally {
    await sql.end()
  }
}

/** Empties the database and migrates it again. Only a database on this machine can be reset, so a production address can never be wiped. */
export async function reset(url, leaveOut) {
  const { hostname } = new URL(url)
  if (!['localhost', '127.0.0.1'].includes(hostname)) {
    throw new Error(`Refusing to reset the database on ${hostname}: reset only runs on a local database.`)
  }
  const sql = postgres(url, { onnotice: false, max: 1 })
  try {
    await sql`drop schema public cascade`
    await sql`create schema public`
  } finally {
    await sql.end()
  }
  await migrate(url, leaveOut)
}

/**
 * Empties the test database and fills it with the 24 products the store opened with, whose deals, several packs and low
 * stock the tests need. Calling `migrate` next brings it to the three products the store sells (three-product-store).
 */
export function resetTestDatabase() {
  return reset(TEST_DATABASE_URL, '0006_three_products.sql')
}

if (process.argv[1] === import.meta.filename) {
  const command = { migrate, reset }[process.argv[2]]
  // Vercel's Neon integration also sets a direct address. Migrations use it, since its pooled address isn't meant for schema changes.
  const url = process.env.DATABASE_URL_UNPOOLED || process.env.DATABASE_URL
  if (!command || !url) {
    console.error('Usage: DATABASE_URL=postgres://… node db/db.mjs migrate|reset')
    process.exit(1)
  }
  await command(url)
}
