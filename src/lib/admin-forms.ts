import type { Unit } from '@/data/catalog'
import { fold } from '@/lib/search'

// The admin forms' rules. Only the server runs the checks, so they can't be skipped. The browser uses only slugify, isChanged, the units and the failure message.

/** Each field at fault with what's wrong, in the order the fields appear on the page. */
export type Errors<F extends string> = Partial<Record<F, string>>

/** A save that was refused, with each field's reason, or the saved row's id. */
export type SaveResult<F extends string> = { errors: Errors<F> } | { id: number }

/** Whether a form holds anything its last save didn't, or for a new row, anything it didn't start with (unsaved-product-notice R2). */
export function isChanged<T extends object>(form: T, saved: T): boolean {
  return (Object.keys(form) as (keyof T)[]).some((field) => form[field] !== saved[field])
}

/** What an admin page says when a change couldn't reach the server or the server failed (R15). */
export const SAVE_FAILED = 'Không lưu được. Vui lòng thử lại.'

/** A name as an address: lowercase, no accents, a dash for each run of spaces and punctuation (R8). */
export function slugify(name: string): string {
  return fold(name)
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
}

/** What's wrong with a slug, if anything: only a–z, digits and single dashes between them (R8). */
export function slugProblem(slug: string): string | undefined {
  if (!slug.trim()) return 'Vui lòng nhập đường dẫn.'
  if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(slug.trim())) return 'Đường dẫn chỉ gồm chữ thường a–z, số và dấu gạch ngang giữa chúng.'
  return undefined
}

/** A whole number as people type it, 9000, 9.000 or 9 000, or null for anything else, such as 9,5 or 9.5. */
export function parseWhole(text: string): number | null {
  const grouped = text.trim().replace(/\s+/g, '.')
  if (!/^-?(\d+|\d{1,3}(\.\d{3})+)$/.test(grouped)) return null
  return Number(grouped.replaceAll('.', ''))
}

function errorsFrom<F extends string, T>(checks: Record<F, (form: T) => string | undefined>, form: T): Errors<F> {
  const errors: Errors<F> = {}
  for (const [field, check] of Object.entries(checks) as [F, (form: T) => string | undefined][]) {
    const message = check(form)
    if (message) errors[field] = message
  }
  return errors
}

export const PRODUCT_FIELDS = ['name', 'slug', 'subcategory', 'description', 'origin', 'storage', 'brand', 'place'] as const
/** A product as its form holds it. The subcategory is its slug, and the place is its place in the popularity order. */
export type ProductForm = Record<(typeof PRODUCT_FIELDS)[number], string>
export type ProductField = 'name' | 'slug' | 'subcategory' | 'place'

/** What a save does with a product's photo: leave it alone, take it away, or put this one in its place (admin-image-feature R6, R8). */
export type Photo = 'keep' | 'remove' | Blob

const PRODUCT_CHECKS: Record<ProductField, (f: ProductForm) => string | undefined> = {
  name: (f) => (f.name.trim() ? undefined : 'Vui lòng nhập tên sản phẩm.'),
  slug: (f) => slugProblem(f.slug),
  subcategory: (f) => (f.subcategory ? undefined : 'Vui lòng chọn danh mục con.'),
  place: (f) => ((parseWhole(f.place) ?? 0) >= 1 ? undefined : 'Thứ tự là một số nguyên từ 1 trở lên.'),
}

/** Name, slug and subcategory are required, the slug follows R8's rule, and the place is a whole number from 1 (R7). */
export function checkProduct(form: ProductForm): Errors<ProductField> {
  return errorsFrom(PRODUCT_CHECKS, form)
}

/** A size as people type it, 1500, 1,5 or 1.5, or null for anything else. */
export function parseSize(text: string): number | null {
  const size = text.trim().replace(',', '.')
  return /^\d+(\.\d+)?$/.test(size) ? Number(size) : null
}

export const UNITS = ['g', 'ml', 'item'] as const satisfies readonly Unit[]

export const PACK_FIELDS = ['label', 'size', 'unit', 'itemName', 'price', 'dealPrice', 'stock', 'sku', 'barcode'] as const
/** A pack as its form holds it. The item name is what one item is called when the unit is item, such as cuộn. */
export type PackForm = Record<(typeof PACK_FIELDS)[number], string> & { forSale: boolean }
export type PackField = 'label' | 'size' | 'unit' | 'price' | 'dealPrice' | 'stock' | 'sku'

const PRICE_PROBLEM = 'Giá là số đồng nguyên lớn hơn 0.'

function dealProblem(f: PackForm): string | undefined {
  if (!f.dealPrice.trim()) return undefined
  const deal = parseWhole(f.dealPrice)
  if (deal === null || deal <= 0) return PRICE_PROBLEM
  if (deal >= (parseWhole(f.price) ?? Infinity)) return 'Giá khuyến mãi phải thấp hơn giá.'
  return undefined
}

const PACK_CHECKS: Record<PackField, (f: PackForm) => string | undefined> = {
  label: (f) => (f.label.trim() ? undefined : 'Vui lòng nhập tên gói.'),
  size: (f) => ((parseSize(f.size) ?? 0) > 0 ? undefined : 'Kích cỡ là một số lớn hơn 0.'),
  unit: (f) => ((UNITS as readonly string[]).includes(f.unit) ? undefined : 'Vui lòng chọn đơn vị.'),
  price: (f) => ((parseWhole(f.price) ?? 0) > 0 ? undefined : PRICE_PROBLEM),
  dealPrice: dealProblem,
  stock: (f) => ((parseWhole(f.stock) ?? -1) >= 0 ? undefined : 'Tồn kho là số nguyên từ 0 trở lên.'),
  sku: (f) => (f.sku.trim() ? undefined : 'Vui lòng nhập mã SKU.'),
}

/** Label, size, unit, price, stock and SKU are required, and the numbers follow R11's rules (R10, R11). */
export function checkPack(form: PackForm): Errors<PackField> {
  return errorsFrom(PACK_CHECKS, form)
}

export const CATEGORY_FIELDS = ['name', 'slug', 'parent'] as const
/** A store category or subcategory as its form holds it. The parent is its store category's slug, empty for a store category. */
export type CategoryForm = Record<(typeof CATEGORY_FIELDS)[number], string>
export type CategoryField = 'name' | 'slug' | 'parent'

const CATEGORY_CHECKS: Record<'name' | 'slug', (f: CategoryForm) => string | undefined> = {
  name: (f) => (f.name.trim() ? undefined : 'Vui lòng nhập tên danh mục.'),
  slug: (f) => slugProblem(f.slug),
}

/** Name and slug are required, and the slug follows R8's rule (R21). Which parent is allowed is checked against the database. */
export function checkCategory(form: CategoryForm): Errors<CategoryField> {
  return errorsFrom(CATEGORY_CHECKS, form)
}
