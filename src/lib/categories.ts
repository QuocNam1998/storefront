import type { TransactionSql } from 'postgres'
import { checkCategory, type CategoryField, type CategoryForm, type SaveResult } from '@/lib/admin-forms'
import { isTaken, sameIds, setPositions, sql, withTimeout } from '@/lib/db'

// The one place the admin pages read and write categories. Product counts include hidden products.

interface AdminSubcategory {
  id: number
  name: string
  slug: string
  products: number
}

export interface AdminCategory {
  id: number
  name: string
  slug: string
  subcategories: AdminSubcategory[]
}

interface CategoryRow extends AdminSubcategory {
  parent_id: number | null
}

/** The store categories in their order, each with its subcategories in their order and how many products each holds (R20). */
export async function listCategories(): Promise<AdminCategory[]> {
  const rows = await withTimeout(sql<CategoryRow[]>`
    select c.id, c.parent_id, c.name, c.slug, count(p.id)::int as products
    from categories c left join products p on p.category_id = c.id
    group by c.id
    order by c.position, c.id`)
  return rows
    .filter((c) => c.parent_id === null)
    .map((c) => ({
      id: c.id,
      name: c.name,
      slug: c.slug,
      subcategories: rows.filter((s) => s.parent_id === c.id).map(({ id, name, slug, products }) => ({ id, name, slug, products })),
    }))
}

interface CategoryPage {
  /** A new category has no id until its first save. */
  id: number | null
  form: CategoryForm
}

/** A category as its form shows it, with its store category's slug as its parent, or null when there's no such category. */
export async function getCategoryForAdmin(id: number): Promise<CategoryPage | null> {
  const [form] = await withTimeout(sql<CategoryForm[]>`
    select c.name, c.slug, coalesce(parent.slug, '') as parent
    from categories c left join categories parent on parent.id = c.parent_id
    where c.id = ${id}`)
  return form ? { id, form: { ...form } } : null
}

type Place = { parentId: number | null; moved: boolean } | { error: string }

/**
 * Where a category goes: under the store category its form names, or at the top for a store category. A category
 * stays the kind it is: a store category takes no parent, and a subcategory's parent must be a store category (R22).
 * Only a new category's kind comes from the page.
 */
async function placeFor(tx: TransactionSql, id: number | null, isSubcategory: boolean, form: CategoryForm): Promise<Place> {
  const [row] = id === null ? [] : await tx<{ parent_id: number | null }[]>`select parent_id from categories where id = ${id} for update`
  if (id !== null && !row) throw new Error(`No category ${id}`)
  if (!(row ? row.parent_id !== null : isSubcategory)) {
    return form.parent ? { error: 'Danh mục cửa hàng không có danh mục cha.' } : { parentId: null, moved: !row }
  }
  const [parent] = await tx<{ id: number }[]>`select id from categories where slug = ${form.parent} and parent_id is null`
  if (!parent) return { error: 'Vui lòng chọn danh mục cửa hàng.' }
  return { parentId: parent.id, moved: !row || row.parent_id !== parent.id }
}

async function writeCategory(tx: TransactionSql, id: number | null, isSubcategory: boolean, form: CategoryForm): Promise<SaveResult<CategoryField>> {
  const place = await placeFor(tx, id, isSubcategory, form)
  if ('error' in place) return { errors: { parent: place.error } }
  const columns = { name: form.name.trim(), slug: form.slug.trim(), parent_id: place.parentId }
  // A new category, or a subcategory moved to another store category, goes last there (R21).
  const [{ next }] = await tx<{ next: number }[]>`
    select coalesce(max(position), 0)::int + 1 as next from categories where parent_id is not distinct from ${place.parentId}::int`
  const fields = place.moved ? { ...columns, position: next } : columns
  const [saved] =
    id === null
      ? await tx<{ id: number }[]>`insert into categories ${tx(fields)} returning id`
      : await tx<{ id: number }[]>`update categories set ${tx(fields)} where id = ${id} returning id`
  return saved
}

/**
 * Adds a store category or a subcategory (id null), or saves one (R21). Refused, with each field's reason, when a
 * check fails, another category has the slug, or the change would break the catalog's two levels (R22).
 */
export async function saveCategory(id: number | null, isSubcategory: boolean, form: CategoryForm): Promise<SaveResult<CategoryField>> {
  const errors = checkCategory(form)
  if (Object.keys(errors).length > 0) return { errors }
  try {
    return await withTimeout(sql.begin((tx) => writeCategory(tx, id, isSubcategory, form)))
  } catch (error) {
    if (isTaken(error, 'categories_slug_key')) return { errors: { slug: 'Đường dẫn này đã có danh mục khác dùng.' } }
    throw error
  }
}

/**
 * Puts the store categories, or one store category's subcategories, in this order, unless the page's list is out of
 * date, and gives back every category as it now is (R21).
 */
export async function orderCategories(ids: number[]): Promise<AdminCategory[]> {
  await withTimeout(
    sql.begin(async (tx) => {
      const [first] = await tx<{ parent_id: number | null }[]>`select parent_id from categories where id = ${ids[0] ?? 0}`
      if (!first) return
      const level = await tx<{ id: number }[]>`select id from categories where parent_id is not distinct from ${first.parent_id}::int for update`
      if (sameIds(level.map((c) => c.id), ids)) await setPositions(tx, 'categories', ids)
    }),
  )
  return listCategories()
}

/**
 * Deletes a store category with no subcategories, or a subcategory with no products, hidden ones included (R23).
 * Answers whether it was deleted: one that isn't empty is left alone.
 */
export async function deleteCategory(id: number): Promise<boolean> {
  const rows = await withTimeout(sql`
    delete from categories c
    where c.id = ${id}
      and not exists (select 1 from categories sub where sub.parent_id = c.id)
      and not exists (select 1 from products p where p.category_id = c.id)
    returning c.id`)
  return rows.length > 0
}
