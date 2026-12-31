import type { Pack, Product } from '@/data/catalog'
import { forSale, sql, toPack, withTimeout, type PackRow } from '@/lib/db'
import { MAX_QTY } from '@/lib/store'

/** What a cart line needs of its product: enough to name, link and picture it without the catalog. */
export type CartProduct = Pick<Product, 'id' | 'slug' | 'name' | 'categorySlug' | 'subcategorySlug' | 'image'>

export interface CartLine {
  packId: number
  qty: number
  product: CartProduct
  pack: Pack
  lineTotal: number
}

/** A line as the store saved it before the cart moved to the server: `p09` and `chai-500ml` (feature decision 0001). */
export interface OldCartLine {
  productId: string
  packId: string
  qty: number
}

interface CartRow extends PackRow {
  qty: number
  product_slug: string
  product_name: string
  image_url: string | null
  category_slug: string
  subcategory_slug: string
}

function toLine(row: CartRow): CartLine {
  const pack = toPack(row)
  const product = {
    id: row.product_id,
    slug: row.product_slug,
    name: row.product_name,
    categorySlug: row.category_slug,
    subcategorySlug: row.subcategory_slug,
    image: row.image_url,
  }
  return { packId: pack.id, qty: row.qty, product, pack, lineTotal: pack.price * row.qty }
}

/**
 * The shopper's cart, in the order the lines were added. Lines for packs no longer for sale are left out, and dropped
 * for good while the store is open (R8, R25). While it's closed nothing in the cart changes (implement-admin-feature R40).
 */
export async function readCart(shopperId: string): Promise<CartLine[]> {
  await withTimeout(sql`
    delete from cart_items c using product_variants v, products p
    where c.variant_id = v.id and p.id = v.product_id and c.shopper_id = ${shopperId} and not ${forSale()}
      and (select open from store_state)`)
  const rows = await withTimeout(sql<CartRow[]>`
    select v.id, v.product_id, v.label, v.price, v.deal_price, v.pack_size::float8 as amount, v.pack_unit, v.item_label,
      v.stock, c.qty, p.slug as product_slug, p.name as product_name, p.image_url, sub.slug as subcategory_slug,
      cat.slug as category_slug
    from cart_items c
    join product_variants v on v.id = c.variant_id
    join products p on p.id = v.product_id
    join categories sub on sub.id = p.category_id
    join categories cat on cat.id = sub.parent_id
    where c.shopper_id = ${shopperId} and ${forSale()}
    order by c.added_at, v.id`)
  return rows.map(toLine)
}

/**
 * Sets how many of a pack the cart holds, up to what is left of it and never more than 99 (R6). 0 takes the line out.
 * A pack that isn't for sale, or has none left, is never added.
 */
export async function setLine(shopperId: string, packId: number, qty: number) {
  if (qty <= 0) {
    await withTimeout(sql`delete from cart_items where shopper_id = ${shopperId} and variant_id = ${packId}`)
    return
  }
  await withTimeout(sql`
    insert into cart_items (shopper_id, variant_id, qty)
    select ${shopperId}, v.id, least(${qty}, ${MAX_QTY}, v.stock) from product_variants v
    join products p on p.id = v.product_id
    where v.id = ${packId} and ${forSale()} and v.stock > 0
    on conflict (shopper_id, variant_id) do update set qty = excluded.qty`)
}

/**
 * Moves a cart the browser saved before the cart moved to the server (R9). Each line is matched by product id and SKU,
 * cut to what is in stock and to 99, and dropped if it no longer matches a pack for sale (feature decision 0001).
 */
export async function moveOldCart(shopperId: string, lines: OldCartLine[]) {
  if (lines.length === 0) return
  await withTimeout(sql`
    insert into cart_items (shopper_id, variant_id, qty)
    select ${shopperId}, v.id, least(o.qty, ${MAX_QTY}, v.stock)
    from unnest(${lines.map((l) => Number(l.productId.slice(1)))}::int[], ${lines.map((l) => l.packId)}::text[],
      ${lines.map((l) => l.qty)}::int[]) as o(product_id, pack, qty)
    join products p on p.id = o.product_id
    join product_variants v on v.product_id = p.id and v.sku = p.slug || '-' || o.pack
    where ${forSale()} and least(o.qty, v.stock) > 0
    on conflict (shopper_id, variant_id) do nothing`)
}
