// The browser tests' own database, the one the built store under test reads.
// Every browser test can read it. A test that changes it must go in a *database.spec.ts file, which runs alone after all
// the others, or it would change what a test running alongside it sees. That includes closing the store and any save on
// the admin pages, and every such test starts from resetDatabase(), which also opens the store. Two exceptions: a cart
// under a new shopper id (cartFor), which no other test can see, and placing an order, which takes a few packs off the
// 100 placeholder stock of a product no other test counts.
import { randomUUID } from 'node:crypto'
import type { BrowserContext } from '@playwright/test'
import postgres from 'postgres'
import { migrate, resetTestDatabase, TEST_DATABASE_URL } from '../db/db.mjs'

export const sql = postgres(TEST_DATABASE_URL, { onnotice: false })

/** Empties the test database and fills it with the starting catalog again. */
export const resetDatabase = resetTestDatabase

/** Brings the starting catalog to the three products the store sells, as its release does (three-product-store). */
export function releaseThreeProducts() {
  return migrate(TEST_DATABASE_URL)
}

type Row = Record<string, string | number | boolean | null>

export async function updatePack(sku: string, fields: Row) {
  await sql`update product_variants set ${sql(fields)} where sku = ${sku}`
}

export async function updateProduct(slug: string, fields: Row) {
  await sql`update products set ${sql(fields)} where slug = ${slug}`
}

/** Gives the browser a cart on the server: a new shopper id in its cookie, holding these packs. */
export async function cartFor(context: BrowserContext, lines: { sku: string; qty: number }[]) {
  const shopper = randomUUID()
  for (const { sku, qty } of lines) {
    await sql`insert into cart_items (shopper_id, variant_id, qty) select ${shopper}, id, ${qty} from product_variants where sku = ${sku}`
  }
  await context.addCookies([{ name: 'thy-shopper', value: shopper, url: 'http://localhost:5173', httpOnly: true }])
  return shopper
}

/** Opens or closes the store, as Thy's control on the admin pages does. */
export async function setStoreOpen(open: boolean) {
  await sql`update store_state set open = ${open}`
}
