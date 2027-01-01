// @vitest-environment node
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import type { CategoryForm } from '@/lib/admin-forms'
import { deleteCategory, getCategoryForAdmin, listCategories, orderCategories, saveCategory } from '@/lib/categories'
import { getCatalog, sql } from '@/lib/db'

vi.mock('next/server', () => ({ connection: async () => {} }))

type Row = Record<string, string | number | boolean | null>
let starting: Row[] = []
let startingProducts: Row[] = []

beforeAll(async () => {
  starting = [...(await sql<Row[]>`select * from categories order by id`)]
  startingProducts = [...(await sql<Row[]>`select id, category_id, hidden from products order by id`)]
})
// Every test here changes categories, so each puts back the starting ones and removes any it added.
afterEach(async () => {
  for (const row of startingProducts) await sql`update products set ${sql(row)} where id = ${row.id}`
  await sql`delete from categories where id > 15 and parent_id is not null`
  await sql`delete from categories where id > 15`
  for (const row of starting) await sql`update categories set ${sql(row)} where id = ${row.id}`
})
afterAll(() => sql.end())

const [DO_AN_VAT, NUOC_UONG, NHU_YEU_PHAM] = [1, 2, 3]
const [NUOC_SUOI, TRA] = [8, 11]
const CA_PHE: CategoryForm = { name: 'Cà phê', slug: 'ca-phe', parent: 'nuoc-uong' }

const subcategoriesOf = async (id: number) => (await listCategories()).find((c) => c.id === id)?.subcategories.map((s) => s.name)

/** Adds a subcategory and gives its id. */
async function add(form: CategoryForm, isSubcategory = true): Promise<number> {
  const result = await saveCategory(null, isSubcategory, form)
  if (!('id' in result)) throw new Error(JSON.stringify(result))
  return result.id
}

describe('listCategories (implement-admin-feature R20)', () => {
  it('lists the 3 store categories and 12 subcategories in order, each subcategory with its product count, hidden ones included', async () => {
    await sql`update products set hidden = true where slug = 'tra-xanh-khong-duong'`
    const categories = await listCategories()
    expect(categories.map((c) => c.name)).toEqual(['Đồ ăn vặt', 'Nước uống', 'Nhu yếu phẩm'])
    expect(categories.flatMap((c) => c.subcategories)).toHaveLength(12)
    expect(categories[1]).toEqual({
      id: NUOC_UONG,
      name: 'Nước uống',
      slug: 'nuoc-uong',
      subcategories: [
        { id: NUOC_SUOI, name: 'Nước suối', slug: 'nuoc-suoi', products: 2 },
        { id: 9, name: 'Nước có ga', slug: 'nuoc-co-ga', products: 2 },
        { id: 10, name: 'Nước ép & sữa', slug: 'nuoc-ep-sua', products: 3 },
        { id: TRA, name: 'Trà', slug: 'tra', products: 1 },
      ],
    })
  })
})

describe('getCategoryForAdmin', () => {
  it('gives a subcategory with its store category as its parent, a store category with none, and null for no such category', async () => {
    expect(await getCategoryForAdmin(TRA)).toEqual({ id: TRA, form: { name: 'Trà', slug: 'tra', parent: 'nuoc-uong' } })
    expect(await getCategoryForAdmin(NUOC_UONG)).toEqual({ id: NUOC_UONG, form: { name: 'Nước uống', slug: 'nuoc-uong', parent: '' } })
    expect(await getCategoryForAdmin(999999)).toBeNull()
  })
})

describe('saveCategory (implement-admin-feature R21, R22, R24)', () => {
  it('adds a subcategory last in its store category, renames it and moves it, and the store follows', async () => {
    const id = await add(CA_PHE)
    expect(await subcategoriesOf(NUOC_UONG)).toEqual(['Nước suối', 'Nước có ga', 'Nước ép & sữa', 'Trà', 'Cà phê'])
    expect(await saveCategory(id, true, { ...CA_PHE, name: ' Cà phê & ca cao ', slug: 'ca-phe-ca-cao' })).toEqual({ id })
    expect(await getCategoryForAdmin(id)).toEqual({ id, form: { name: 'Cà phê & ca cao', slug: 'ca-phe-ca-cao', parent: 'nuoc-uong' } })
    // The store shows it once it has a product for sale (three-product-store R5).
    await sql`update products set category_id = ${id} where slug = 'tra-xanh-khong-duong'`
    const store = (await getCatalog()).categories.find((c) => c.slug === 'nuoc-uong')
    expect(store?.subcategories.at(-1)).toEqual({ slug: 'ca-phe-ca-cao', name: 'Cà phê & ca cao' })

    // Moved to another store category, it goes last there, with its products.
    expect(await saveCategory(id, true, { name: 'Cà phê & ca cao', slug: 'ca-phe-ca-cao', parent: 'do-an-vat' })).toEqual({ id })
    expect(await subcategoriesOf(DO_AN_VAT)).toEqual(['Snack & khoai tây chiên', 'Bánh quy & bánh gạo', 'Hạt & trái cây sấy', 'Kẹo', 'Cà phê & ca cao'])
    expect((await getCatalog()).products.find((p) => p.slug === 'tra-xanh-khong-duong')).toMatchObject({ categorySlug: 'do-an-vat', subcategorySlug: 'ca-phe-ca-cao' })
  })

  it('adds a store category last, with a subcategory the store shows under it', async () => {
    const id = await add({ name: 'Đồ đông lạnh', slug: 'do-dong-lanh', parent: '' }, false)
    const kem = await add({ name: 'Kem', slug: 'kem', parent: 'do-dong-lanh' })
    const categories = await listCategories()
    expect(categories.at(-1)).toMatchObject({ id, name: 'Đồ đông lạnh', subcategories: [{ name: 'Kem', products: 0 }] })
    await sql`update products set category_id = ${kem} where slug = 'tra-xanh-khong-duong'`
    expect((await getCatalog()).categories.at(-1)).toEqual({ slug: 'do-dong-lanh', name: 'Đồ đông lạnh', subcategories: [{ slug: 'kem', name: 'Kem' }] })
  })

  it('renames a store category and changes its slug, keeping its place', async () => {
    expect(await saveCategory(NUOC_UONG, false, { name: 'Đồ uống', slug: 'do-uong', parent: '' })).toEqual({ id: NUOC_UONG })
    expect((await listCategories()).map((c) => c.slug)).toEqual(['do-an-vat', 'do-uong', 'nhu-yeu-pham'])
  })

  it('refuses a broken form or another category’s slug, changing nothing', async () => {
    const before = await sql`select * from categories order by id`
    expect(await saveCategory(TRA, true, { ...CA_PHE, name: '' })).toEqual({ errors: { name: 'Vui lòng nhập tên danh mục.' } })
    expect(await saveCategory(TRA, true, { ...CA_PHE, slug: 'Ca Phe!' })).toEqual({ errors: { slug: 'Đường dẫn chỉ gồm chữ thường a–z, số và dấu gạch ngang giữa chúng.' } })
    for (const slug of ['nuoc-suoi', 'nuoc-uong']) {
      expect(await saveCategory(TRA, true, { ...CA_PHE, slug }), slug).toEqual({ errors: { slug: 'Đường dẫn này đã có danh mục khác dùng.' } })
      expect(await saveCategory(null, true, { ...CA_PHE, slug }), slug).toEqual({ errors: { slug: 'Đường dẫn này đã có danh mục khác dùng.' } })
    }
    expect(await sql`select * from categories order by id`).toEqual(before)
  })

  it('keeps two levels: a subcategory’s parent must be a store category, and a store category takes no parent (R22)', async () => {
    const before = await sql`select * from categories order by id`
    const noParent = { errors: { parent: 'Vui lòng chọn danh mục cửa hàng.' } }
    const storeHasNone = { errors: { parent: 'Danh mục cửa hàng không có danh mục cha.' } }
    // A subcategory under a subcategory, under nothing, or turned into a store category.
    expect(await saveCategory(null, true, { ...CA_PHE, parent: 'tra' })).toEqual(noParent)
    expect(await saveCategory(null, true, { ...CA_PHE, parent: '' })).toEqual(noParent)
    expect(await saveCategory(TRA, false, { name: 'Trà', slug: 'tra', parent: '' })).toEqual(noParent)
    // A store category given a parent, new or not.
    expect(await saveCategory(NHU_YEU_PHAM, false, { name: 'Nhu yếu phẩm', slug: 'nhu-yeu-pham', parent: 'nuoc-uong' })).toEqual(storeHasNone)
    expect(await saveCategory(NHU_YEU_PHAM, true, { name: 'Nhu yếu phẩm', slug: 'nhu-yeu-pham', parent: 'nuoc-uong' })).toEqual(storeHasNone)
    expect(await saveCategory(null, false, { ...CA_PHE, parent: 'nuoc-uong' })).toEqual(storeHasNone)
    expect(await sql`select * from categories order by id`).toEqual(before)
  })
})

describe('orderCategories (implement-admin-feature R21)', () => {
  it('reorders the store categories, or one store category’s subcategories, and the store follows', async () => {
    await orderCategories([NHU_YEU_PHAM, DO_AN_VAT, NUOC_UONG])
    expect((await getCatalog()).categories.map((c) => c.slug)).toEqual(['nhu-yeu-pham', 'do-an-vat', 'nuoc-uong'])
    const id = await add(CA_PHE)
    const categories = await orderCategories([id, NUOC_SUOI, 9, 10, TRA])
    expect(categories.find((c) => c.id === NUOC_UONG)?.subcategories.map((s) => s.name)).toEqual(['Cà phê', 'Nước suối', 'Nước có ga', 'Nước ép & sữa', 'Trà'])
  })

  it('changes nothing when the page’s list is out of date, mixes levels, or is empty', async () => {
    const before = await sql`select * from categories order by id`
    for (const ids of [[TRA, NUOC_SUOI, 9], [TRA, NUOC_SUOI, 9, 10, 4], [NUOC_UONG, NUOC_SUOI, 9, 10], []]) {
      await orderCategories(ids)
    }
    expect(await sql`select * from categories order by id`).toEqual(before)
  })
})

describe('deleteCategory (implement-admin-feature R23)', () => {
  it('deletes nothing from a store category with subcategories, or a subcategory with products, hidden ones included', async () => {
    await sql`update products set hidden = true where slug = 'tra-xanh-khong-duong'`
    expect(await deleteCategory(NUOC_UONG)).toBe(false)
    expect(await deleteCategory(TRA)).toBe(false)
    expect(await deleteCategory(999999)).toBe(false)
    expect(await sql`select count(*)::int as n from categories`).toEqual([{ n: 15 }])
  })

  it('deletes an empty subcategory, then the store category it emptied, and the store follows', async () => {
    const store = await add({ name: 'Đồ đông lạnh', slug: 'do-dong-lanh', parent: '' }, false)
    const kem = await add({ name: 'Kem', slug: 'kem', parent: 'do-dong-lanh' })
    expect(await deleteCategory(store)).toBe(false)
    expect(await deleteCategory(kem)).toBe(true)
    expect(await deleteCategory(store)).toBe(true)
    expect((await getCatalog()).categories.map((c) => c.slug)).toEqual(['do-an-vat', 'nuoc-uong', 'nhu-yeu-pham'])
  })
})
