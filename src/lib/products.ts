import {
  checkPack,
  checkProduct,
  parseSize,
  parseWhole,
  type PackField,
  type PackForm,
  type ProductField,
  type ProductForm,
  type SaveResult,
} from '@/lib/admin-forms'
import { forSale, isTaken, sameIds, setPositions, sql, withTimeout } from '@/lib/db'

// The one place the admin pages read and write products and packs. Reads include hidden products and packs not for sale.

export interface ProductRow {
  id: number
  name: string
  subcategory: string
  subcategorySlug: string
  categorySlug: string
  packs: number
  stock: number
  hidden: boolean
  /** Whether the store sells it: shown and with a pack for sale (implement-admin-feature R6). */
  forSale: boolean
}

/** Every product in popularity order, with its subcategory, pack count and stock across its packs (R6). */
export async function listProducts(): Promise<ProductRow[]> {
  const rows = await withTimeout(sql<ProductRow[]>`
    select p.id, p.name, sub.name as subcategory, sub.slug as "subcategorySlug", cat.slug as "categorySlug",
      count(v.id)::int as packs, coalesce(sum(v.stock), 0)::int as stock, p.hidden,
      coalesce(bool_or(${forSale()}), false) as "forSale"
    from products p
    join categories sub on sub.id = p.category_id
    join categories cat on cat.id = sub.parent_id
    left join product_variants v on v.product_id = p.id
    group by p.id, sub.id, cat.id
    order by p.position, p.id`)
  return [...rows]
}

export interface AdminProduct {
  id: number
  hidden: boolean
  form: ProductForm
}

/** A product as its edit form shows it, or null when there's no such product. */
export async function getProductForAdmin(id: number): Promise<AdminProduct | null> {
  const [row] = await withTimeout(sql<(Omit<ProductForm, 'place'> & { hidden: boolean; place: number })[]>`
    select p.hidden, p.name, p.slug, sub.slug as subcategory, p.description, p.origin, p.storage, coalesce(p.brand, '') as brand,
      (select count(*)::int + 1 from products q where (q.position, q.id) < (p.position, p.id)) as place
    from products p join categories sub on sub.id = p.category_id
    where p.id = ${id}`)
  if (!row) return null
  const { hidden, place, ...form } = row
  return { id, hidden, form: { ...form, place: String(place) } }
}

/** The place a new product starts at: last in the popularity order. */
export async function newProductPlace(): Promise<number> {
  const [row] = await withTimeout(sql<{ place: number }[]>`select count(*)::int + 1 as place from products`)
  return row.place
}

/**
 * Adds a product (no id) or saves one, and moves it to its place in the popularity order, renumbering the rest
 * (R7, R8). Refused, with each field's reason, when a check fails, the subcategory isn't a subcategory (R22) or
 * another product has the slug.
 */
export async function saveProduct(id: number | null, form: ProductForm): Promise<SaveResult<ProductField>> {
  const errors = checkProduct(form)
  if (Object.keys(errors).length > 0) return { errors }
  try {
    return await withTimeout(
      sql.begin(async (tx): Promise<SaveResult<ProductField>> => {
        const [sub] = await tx<{ id: number }[]>`select id from categories where slug = ${form.subcategory} and parent_id is not null`
        if (!sub) return { errors: { subcategory: 'Vui lòng chọn danh mục con.' } }
        const fields = {
          category_id: sub.id,
          name: form.name.trim(),
          slug: form.slug.trim(),
          description: form.description.trim(),
          origin: form.origin.trim(),
          storage: form.storage.trim(),
          brand: form.brand.trim() || null,
        }
        const [saved] =
          id === null
            ? await tx<{ id: number }[]>`insert into products ${tx({ ...fields, position: 0 })} returning id`
            : await tx<{ id: number }[]>`update products set ${tx(fields)} where id = ${id} returning id`
        if (!saved) throw new Error(`No product ${id}`)
        const order = await tx<{ id: number }[]>`select id from products order by position, id for update`
        const ids = order.map((p) => p.id).filter((p) => p !== saved.id)
        ids.splice((parseWhole(form.place) ?? 1) - 1, 0, saved.id)
        await setPositions(tx, 'products', ids)
        return { id: saved.id }
      }),
    )
  } catch (error) {
    if (isTaken(error, 'products_slug_key')) return { errors: { slug: 'Đường dẫn này đã có sản phẩm khác dùng.' } }
    throw error
  }
}

/** Hides a product from the store or shows it again, keeping everything about it (R17, R18). */
export async function setProductHidden(id: number, hidden: boolean): Promise<boolean> {
  const [row] = await withTimeout(sql<{ hidden: boolean }[]>`update products set hidden = ${hidden} where id = ${id} returning hidden`)
  if (!row) throw new Error(`No product ${id}`)
  return row.hidden
}

/** A pack as its product's edit page lists it. One that isn't active is marked Ngừng bán (R10, R19). */
export interface AdminPack {
  id: number
  label: string
  price: number
  dealPrice: number | null
  stock: number
  active: boolean
}

/** Every pack of a product in its order, those not for sale included (R10). */
export async function listPacks(productId: number): Promise<AdminPack[]> {
  const rows = await withTimeout(sql<AdminPack[]>`
    select id, label, price, deal_price as "dealPrice", stock, is_active as active
    from product_variants where product_id = ${productId}
    order by position, id`)
  return [...rows]
}

interface PackPage {
  product: { id: number; name: string }
  /** A new pack has no id until its first save. */
  id: number | null
  form: PackForm
}

const NEW_PACK: PackForm = { label: '', size: '', unit: '', itemName: '', price: '', dealPrice: '', stock: '', sku: '', barcode: '', forSale: true }

/** A pack as its form shows it, or an empty one when packId is null. Null when there's no such product, or the pack isn't its. */
export async function getPackForAdmin(productId: number, packId: number | null): Promise<PackPage | null> {
  const [product] = await withTimeout(sql<{ id: number; name: string }[]>`select id, name from products where id = ${productId}`)
  if (!product) return null
  if (packId === null) return { product, id: null, form: NEW_PACK }
  const [form] = await withTimeout(sql<PackForm[]>`
    select label, replace(pack_size::text, '.', ',') as size, pack_unit as unit, coalesce(item_label, '') as "itemName",
      price::text as price, coalesce(deal_price::text, '') as "dealPrice", stock::text as stock, sku,
      coalesce(barcode, '') as barcode, is_active as "forSale"
    from product_variants where id = ${packId} and product_id = ${productId}`)
  return form ? { product, id: packId, form: { ...form } } : null
}

/** A checked pack form as the table's columns. The item name is kept only for unit item. */
function packColumns(form: PackForm) {
  return {
    label: form.label.trim(),
    pack_size: parseSize(form.size),
    pack_unit: form.unit,
    item_label: form.unit === 'item' ? form.itemName.trim() || null : null,
    price: parseWhole(form.price),
    deal_price: form.dealPrice.trim() ? parseWhole(form.dealPrice) : null,
    stock: parseWhole(form.stock),
    sku: form.sku.trim(),
    barcode: form.barcode.trim() || null,
    is_active: form.forSale,
  }
}

/**
 * Adds a pack last in its product's order (no packId) or saves one. Refused, with each field's reason, when a check
 * fails or another pack has the SKU (R10, R11). Carts keep their quantities whatever the new stock (R14).
 */
export async function savePack(productId: number, packId: number | null, form: PackForm): Promise<SaveResult<PackField>> {
  const errors = checkPack(form)
  if (Object.keys(errors).length > 0) return { errors }
  const columns = packColumns(form)
  try {
    return await withTimeout(
      sql.begin(async (tx): Promise<SaveResult<PackField>> => {
        if (packId !== null) {
          const [saved] = await tx<{ id: number }[]>`update product_variants set ${tx(columns)} where id = ${packId} and product_id = ${productId} returning id`
          if (!saved) throw new Error(`No pack ${packId} of product ${productId}`)
          return saved
        }
        const [{ next }] = await tx<{ next: number }[]>`select coalesce(max(position), 0)::int + 1 as next from product_variants where product_id = ${productId}`
        const [added] = await tx<{ id: number }[]>`insert into product_variants ${tx({ ...columns, product_id: productId, position: next })} returning id`
        return added
      }),
    )
  } catch (error) {
    if (isTaken(error, 'product_variants_sku_key')) return { errors: { sku: 'Mã SKU này đã có gói khác dùng.' } }
    throw error
  }
}

/**
 * Puts a product's packs in this order, unless the page's list is out of date (a pack added or moved elsewhere), and
 * gives back the packs as they now are (R12). The first pack for sale is the one the store's tiles show.
 */
export async function orderPacks(productId: number, ids: number[]): Promise<AdminPack[]> {
  await withTimeout(
    sql.begin(async (tx) => {
      const current = await tx<{ id: number }[]>`select id from product_variants where product_id = ${productId} for update`
      if (sameIds(current.map((p) => p.id), ids)) await setPositions(tx, 'product_variants', ids)
    }),
  )
  return listPacks(productId)
}
