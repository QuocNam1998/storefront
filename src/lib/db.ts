import { connection } from 'next/server'
import postgres, { type TransactionSql } from 'postgres'
import { cache } from 'react'
import type { Catalog, Pack, Product, Unit } from '@/data/catalog'

/** The store's connection pool to the database in DATABASE_URL. It connects on the first query. */
// Try the database again within 100 ms of a failed connection. By default the wait grows with every failure, up to
// 20 s, and the store would keep showing the error page long after the database was back (R15).
export const sql = postgres(process.env.DATABASE_URL, { onnotice: false, backoff: 0.1 })

// After this long the page stops waiting and shows the error page instead (R32).
const GIVE_UP_MS = 10_000

/** Fails once 10 seconds have passed, so a database that never answers ends in the error page, not an endless skeleton. */
export function withTimeout<T>(promise: Promise<T>): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined
  const giveUp = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error(`The database gave no answer in ${GIVE_UP_MS / 1000} s`)), GIVE_UP_MS)
  })
  return Promise.race([promise, giveUp]).finally(() => clearTimeout(timer))
}

/**
 * True for a pack a shopper can buy: active, sold by the pack, and its product isn't hidden (decision 0014). Needs the
 * pack as `v` and its product as `p`.
 */
export const forSale = () => sql`(v.is_active and v.sold_by = 'each' and not p.hidden)`

interface CategoryRow {
  id: number
  parent_id: number | null
  slug: string
  name: string
}

interface ProductRow {
  id: number
  slug: string
  name: string
  description: string
  origin: string
  storage: string
  image_url: string | null
  category_slug: string
  subcategory_slug: string
}

export interface PackRow {
  id: number
  product_id: number
  label: string
  price: number
  deal_price: number | null
  amount: number
  pack_unit: Unit
  item_label: string | null
  stock: number
}

export function toPack(row: PackRow): Pack {
  const pack: Pack = { id: row.id, label: row.label, price: row.deal_price ?? row.price, amount: row.amount, unit: row.pack_unit, stock: row.stock }
  if (row.deal_price) pack.wasPrice = row.price
  if (row.item_label) pack.itemLabel = row.item_label
  return pack
}

function toProduct(row: ProductRow, packs: Pack[]): Product {
  const product: Product = {
    id: row.id,
    slug: row.slug,
    name: row.name,
    categorySlug: row.category_slug,
    subcategorySlug: row.subcategory_slug,
    description: row.description,
    image: row.image_url,
    packs,
  }
  if (row.origin) product.origin = row.origin
  if (row.storage) product.storage = row.storage
  return product
}

function toProducts(productRows: ProductRow[], packRows: PackRow[]): Product[] {
  const packs = new Map<number, Pack[]>()
  for (const row of packRows) packs.set(row.product_id, [...(packs.get(row.product_id) ?? []), toPack(row)])
  return productRows
    .map((row) => toProduct(row, packs.get(row.id) ?? []))
    .filter((product) => product.packs.length > 0)
}

/**
 * Everything for sale: packs that are active and sold by the pack of products that aren't hidden, and the products that
 * still have one. A category or subcategory with no such product is left out (three-product-store R5). Brand, SKU, barcode and attributes are never read, so no page can show them. Read once per request,
 * however many parts ask.
 */
export const getCatalog = cache(async (): Promise<Catalog> => {
  // Pages read the catalog on every request, never while the site is being built.
  await connection()
  const [categoryRows, productRows, packRows] = await withTimeout(Promise.all([
    sql<CategoryRow[]>`select id, parent_id, slug, name from categories order by position, id`,
    sql<ProductRow[]>`
      select p.id, p.slug, p.name, p.description, p.origin, p.storage, p.image_url, sub.slug as subcategory_slug, cat.slug as category_slug
      from products p
      join categories sub on sub.id = p.category_id
      join categories cat on cat.id = sub.parent_id
      order by p.position, p.id`,
    sql<PackRow[]>`
      select v.id, v.product_id, v.label, v.price, v.deal_price, v.pack_size::float8 as amount, v.pack_unit, v.item_label, v.stock
      from product_variants v
      join products p on p.id = v.product_id
      where ${forSale()}
      order by v.position, v.id`,
  ]))
  const products = toProducts(productRows, packRows)
  const filled = new Set(products.map((p) => p.subcategorySlug))
  const categories = categoryRows
    .filter((c) => c.parent_id === null)
    .map((c) => ({
      slug: c.slug,
      name: c.name,
      subcategories: categoryRows.filter((s) => s.parent_id === c.id && filled.has(s.slug)).map((s) => ({ slug: s.slug, name: s.name })),
    }))
    .filter((c) => c.subcategories.length > 0)
  return { categories, products }
})

/** Whether shoppers can change their carts and place orders. Thy closes the store for maintenance (decision 0014). */
export async function isStoreOpen(): Promise<boolean> {
  const [row] = await withTimeout(sql<{ open: boolean }[]>`select open from store_state`)
  return row.open
}

/** Opens or closes the store and returns its state as it now is. Closing waits for orders already being placed. */
export async function setStoreOpen(open: boolean): Promise<boolean> {
  const [row] = await withTimeout(sql<{ open: boolean }[]>`update store_state set open = ${open} returning open`)
  return row.open
}

/** Whether a save broke the UNIQUE rule on this column, such as a slug another row already has. */
export function isTaken(error: unknown, constraint: string): boolean {
  return error instanceof sql.PostgresError && error.code === '23505' && error.constraint_name === constraint
}

/** Whether a page's list holds exactly the rows there are now, so its new order can be saved without losing or adding one. */
export function sameIds(now: number[], ids: number[]): boolean {
  const sorted = (list: number[]) => [...list].sort((a, b) => a - b).join()
  return now.length === ids.length && sorted(now) === sorted(ids)
}

/**
 * Numbers these rows 1, 2, 3… in the order given, for the packs of a product, the categories at one level, or every
 * product's popularity. The caller passes every row in that group, read in the same transaction.
 */
export async function setPositions(tx: TransactionSql, table: 'products' | 'product_variants' | 'categories', ids: number[]) {
  await tx`
    update ${tx(table)} t set position = v.position
    from unnest(${ids}::int[]) with ordinality as v(id, position)
    where t.id = v.id`
}
