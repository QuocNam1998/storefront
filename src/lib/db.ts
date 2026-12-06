import { connection } from 'next/server'
import postgres from 'postgres'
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
 * Everything for sale: packs that are active and sold by the pack, and the products that still have one. Brand, SKU,
 * barcode and attributes are never read, so no page can show them. Read once per request, however many parts ask.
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
      select id, product_id, label, price, deal_price, pack_size::float8 as amount, pack_unit, item_label, stock
      from product_variants
      where is_active and sold_by = 'each'
      order by position, id`,
  ]))
  const categories = categoryRows
    .filter((c) => c.parent_id === null)
    .map((c) => ({
      slug: c.slug,
      name: c.name,
      subcategories: categoryRows.filter((s) => s.parent_id === c.id).map((s) => ({ slug: s.slug, name: s.name })),
    }))
  return { categories, products: toProducts(productRows, packRows) }
})
