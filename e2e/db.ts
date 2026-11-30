// The browser tests' own database, the one the built store under test reads.
// Every browser test can read it. A test that changes it must go in database.spec.ts, which runs alone after all the
// others, or it would change what a test running alongside it sees.
import postgres from 'postgres'
import { reset, TEST_DATABASE_URL } from '../db/db.mjs'

export const sql = postgres(TEST_DATABASE_URL, { onnotice: false })

/** Empties the test database and fills it with the starting catalog again. */
export function resetDatabase() {
  return reset(TEST_DATABASE_URL)
}

type Row = Record<string, string | number | boolean | null>

export async function updatePack(sku: string, fields: Row) {
  await sql`update product_variants set ${sql(fields)} where sku = ${sku}`
}

export async function updateProduct(slug: string, fields: Row) {
  await sql`update products set ${sql(fields)} where slug = ${slug}`
}

export async function packId(sku: string): Promise<number> {
  const [row] = await sql<{ id: number }[]>`select id from product_variants where sku = ${sku}`
  if (!row) throw new Error(`The test database has no pack ${sku}`)
  return row.id
}
