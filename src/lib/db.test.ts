// @vitest-environment node
import { randomUUID } from 'node:crypto'
import postgres from 'postgres'
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { setLine, readCart } from '@/lib/carts'
import { EMPTY } from '@/lib/checkout'
import { getCatalog, isStoreOpen, setStoreOpen, sql } from '@/lib/db'
import { createOrder, getOrder, setOrderStatus } from '@/lib/orders'
import { formatPrice, stockLevel } from '@/lib/store'
import { migrate, resetTestDatabase, TEST_DATABASE_URL } from '../../db/db.mjs'

// Outside a request there's nothing to mark as rendered per request.
vi.mock('next/server', () => ({ connection: async () => {} }))

afterAll(() => sql.end())

describe('the store tables', () => {
  it('all exist after migrating (R1)', async () => {
    const tables = await sql`select table_name from information_schema.tables where table_schema = 'public' order by 1`
    expect(tables.map((t) => t.table_name)).toEqual([
      'cart_items',
      'categories',
      'order_items',
      'orders',
      'product_variants',
      'products',
      'schema_migrations',
      'sign_in_tries',
      'store_state',
    ])
  })

  it('refuse a second pack with the same SKU, a product with no subcategory and a pack with no product (R23)', async () => {
    await expect(sql`
      insert into product_variants (product_id, sku, pack_size, pack_unit, label, price, position)
      values (9, 'nuoc-suoi-tinh-khiet-chai-500ml', 500, 'ml', 'Chai 500 ml', 5000, 4)
    `).rejects.toMatchObject({ code: '23505' })
    await expect(sql`
      insert into products (category_id, name, slug, position) values (null, 'Không có nhóm', 'khong-co-nhom', 25)
    `).rejects.toMatchObject({ code: '23502' })
    await expect(sql`
      insert into product_variants (product_id, sku, pack_size, pack_unit, label, price, position)
      values (null, 'khong-co-san-pham', 1, 'item', 'Gói', 1000, 1)
    `).rejects.toMatchObject({ code: '23502' })
  })
})

describe('the starting catalog (R3)', () => {
  it('holds 3 categories, 12 subcategories, 24 products and 32 packs', async () => {
    const [counts] = await sql`
      select
        (select count(*) from categories where parent_id is null)::int as categories,
        (select count(*) from categories where parent_id is not null)::int as subcategories,
        (select count(*) from products)::int as products,
        (select count(*) from product_variants)::int as packs
    `
    expect(counts).toEqual({ categories: 3, subcategories: 12, products: 24, packs: 32 })
  })

  it('has every pack active and sold by the pack, each with its own SKU made from the product and pack', async () => {
    const packs = await sql`select sku, is_active, sold_by from product_variants`
    expect(packs.every((p) => p.is_active && p.sold_by === 'each')).toBe(true)
    expect(new Set(packs.map((p) => p.sku)).size).toBe(32)
    const [water] = await sql`
      select v.sku from product_variants v join products p on p.id = v.product_id
      where p.name = 'Nước suối tinh khiết' and v.label = 'Chai 500 ml'
    `
    expect(water.sku).toBe('nuoc-suoi-tinh-khiet-chai-500ml')
  })

  it('starts every pack at 100 in stock, except Nước dừa đóng hộp at 5 and Dầu gội at 0', async () => {
    const others = await sql`select p.name, v.label, v.stock from product_variants v join products p on p.id = v.product_id where v.stock <> 100 order by p.position`
    expect(others.map((o) => [o.name, o.label, o.stock])).toEqual([
      ['Nước dừa đóng hộp', 'Hộp 330 ml', 5],
      ['Dầu gội', 'Chai 650 ml', 0],
    ])
  })

  it('leaves every brand, barcode, image and attribute set empty', async () => {
    const [filled] = await sql`
      select
        (select count(*) from products where brand is not null or image_url is not null or attributes <> '{}')::int as products,
        (select count(*) from product_variants where barcode is not null or attributes <> '{}')::int as packs
    `
    expect(filled).toEqual({ products: 0, packs: 0 })
  })

  it('leaves every origin and storage text empty, except Nước ép cam’s storage, moved out of its description (product-details R4, R6)', async () => {
    const filled = await sql`select name, description, origin, storage from products where origin <> '' or storage <> ''`
    expect(filled).toEqual([
      { name: 'Nước ép cam', description: 'Nước cam ép nguyên chất, không thêm đường.', origin: '', storage: 'Bảo quản lạnh' },
    ])
  })

  it('orders the packs of Nước suối tinh khiết Chai 500 ml, Lốc 6 chai, Thùng 24 chai (R23)', async () => {
    const packs = await sql`
      select v.label from product_variants v join products p on p.id = v.product_id
      where p.slug = 'nuoc-suoi-tinh-khiet' order by v.position
    `
    expect(packs.map((p) => p.label)).toEqual(['Chai 500 ml', 'Lốc 6 chai', 'Thùng 24 chai'])
  })

  it('gives a new product an id after the 24 (feature decision 0001)', async () => {
    const [next] = await sql`select last_value::int from products_id_seq`
    expect(next.last_value).toBeGreaterThanOrEqual(24)
  })
})

describe('getCatalog', () => {
  // These tests change the starting catalog, so each one puts it back.
  afterEach(async () => {
    await sql`update product_variants set is_active = true, sold_by = 'each', barcode = null, attributes = '{}'`
    await sql`update products set brand = null, attributes = '{}', origin = '', hidden = false`
  })

  it('holds exactly the 24 products of the spec appendix, with their packs, prices, old prices and stock (R3)', async () => {
    // One line per appendix row: name | subcategory | packs: price (old price) | first pack's stock.
    const appendix = [
      'Khoai tây chiên vị tảo biển | Snack & khoai tây chiên | Gói 52 g: 12.000 · Lốc 5 gói: 55.000 | in',
      'Snack rong biển sấy giòn | Snack & khoai tây chiên | Lốc 3 gói × 5 g: 25.000 | in',
      'Bánh quy bơ | Bánh quy & bánh gạo | Hộp 454 g: 89.000 | in',
      'Bánh gạo nướng vị ngọt | Bánh quy & bánh gạo | Gói 150 g: 28.000 | in',
      'Hạt điều rang muối | Hạt & trái cây sấy | Hũ 250 g: 115.000 (135.000) · Hũ 500 g: 220.000 | in',
      'Đậu phộng da cá | Hạt & trái cây sấy | Gói 200 g: 32.000 | in',
      'Mít sấy giòn | Hạt & trái cây sấy | Gói 100 g: 35.000 | in',
      'Kẹo dẻo trái cây | Kẹo | Gói 100 g: 18.000 | in',
      'Nước suối tinh khiết | Nước suối | Chai 500 ml: 5.000 · Lốc 6 chai: 28.000 · Thùng 24 chai: 99.000 (115.000) | in',
      'Nước khoáng thiên nhiên | Nước suối | Chai 1,5 L: 12.000 · Lốc 6 chai: 68.000 | in',
      'Nước khoáng có ga | Nước có ga | Lon 330 ml: 15.000 · Lốc 6 lon: 85.000 | in',
      'Soda chanh | Nước có ga | Lon 330 ml: 10.000 · Lốc 6 lon: 56.000 | in',
      'Nước ép cam | Nước ép & sữa | Chai 1 L: 45.000 | in',
      'Sữa đậu nành | Nước ép & sữa | Lốc 4 hộp × 200 ml: 22.000 | in',
      'Trà xanh không đường | Trà | Chai 450 ml: 10.000 · Thùng 24 chai: 220.000 | in',
      'Nước dừa đóng hộp | Nước ép & sữa | Hộp 330 ml: 18.000 | low',
      'Giấy vệ sinh 3 lớp | Giấy & khăn giấy | Lốc 10 cuộn: 79.000 | in',
      'Khăn giấy rút | Giấy & khăn giấy | Lốc 3 gói × 180 tờ: 45.000 | in',
      'Nước rửa chén hương chanh | Vệ sinh nhà cửa | Chai 750 g: 32.000 | in',
      'Nước giặt | Vệ sinh nhà cửa | Túi 3,6 kg: 185.000 (215.000) | in',
      'Kem đánh răng | Chăm sóc cá nhân | Tuýp 180 g: 38.000 | in',
      'Dầu gội | Chăm sóc cá nhân | Chai 650 ml: 129.000 | out',
      'Gạo ST25 | Gạo & gia vị | Túi 5 kg: 185.000 | in',
      'Nước mắm | Gạo & gia vị | Chai 500 ml: 55.000 | in',
    ]
    const catalog = await getCatalog()
    const dong = (n: number) => formatPrice(n).replace(/\s₫$/, '')
    const subcategoryName = new Map(catalog.categories.flatMap((c) => c.subcategories).map((s) => [s.slug, s.name]))
    const rows = catalog.products.map((p) => {
      const packs = p.packs.map((k) => `${k.label}: ${dong(k.price)}${k.wasPrice ? ` (${dong(k.wasPrice)})` : ''}`)
      return [p.name, subcategoryName.get(p.subcategorySlug), packs.join(' · '), stockLevel(p.packs[0].stock)].join(' | ')
    })
    expect(rows).toEqual(appendix)
  })

  it('has the three categories and their twelve subcategories in order', async () => {
    const { categories } = await getCatalog()
    expect(categories.map((c) => [c.name, c.subcategories.map((s) => s.name)])).toEqual([
      ['Đồ ăn vặt', ['Snack & khoai tây chiên', 'Bánh quy & bánh gạo', 'Hạt & trái cây sấy', 'Kẹo']],
      ['Nước uống', ['Nước suối', 'Nước có ga', 'Nước ép & sữa', 'Trà']],
      ['Nhu yếu phẩm', ['Giấy & khăn giấy', 'Vệ sinh nhà cửa', 'Chăm sóc cá nhân', 'Gạo & gia vị']],
    ])
  })

  it('hides a pack that is not active, and a product left with no pack for sale (R25)', async () => {
    await sql`update product_variants set is_active = false where sku = 'nuoc-suoi-tinh-khiet-thung-24-chai'`
    await sql`update product_variants set is_active = false where sku = 'banh-quy-bo-hop-454g'`
    const { products } = await getCatalog()
    expect(products.find((p) => p.slug === 'nuoc-suoi-tinh-khiet')?.packs.map((k) => k.label)).toEqual(['Chai 500 ml', 'Lốc 6 chai'])
    expect(products.some((p) => p.slug === 'banh-quy-bo')).toBe(false)
  })

  it('leaves out a hidden product and all its packs (implement-admin-feature R18)', async () => {
    await sql`update products set hidden = true where slug = 'dau-goi'`
    const { products } = await getCatalog()
    expect(products).toHaveLength(23)
    expect(products.some((p) => p.slug === 'dau-goi')).toBe(false)
  })

  it('leaves out a category or subcategory with nothing for sale, and keeps one whose products are sold out (three-product-store R5)', async () => {
    const subcategoriesOf = async (slug: string) => (await getCatalog()).categories.find((c) => c.slug === slug)?.subcategories.map((s) => s.slug)
    await sql`update products set hidden = true where slug in ('kem-danh-rang', 'tra-xanh-khong-duong')`
    // Chăm sóc cá nhân keeps only Dầu gội, which is sold out. Trà has nothing left.
    expect(await subcategoriesOf('nhu-yeu-pham')).toContain('cham-soc-ca-nhan')
    expect(await subcategoriesOf('nuoc-uong')).toEqual(['nuoc-suoi', 'nuoc-co-ga', 'nuoc-ep-sua'])
    await sql`update products set hidden = true where id <= 8`
    expect(await subcategoriesOf('do-an-vat')).toBeUndefined()
  })

  it('treats a pack sold by weight as not for sale (R26)', async () => {
    await sql`update product_variants set sold_by = 'weight' where sku = 'nuoc-suoi-tinh-khiet-loc-6-chai'`
    const { products } = await getCatalog()
    expect(products.find((p) => p.slug === 'nuoc-suoi-tinh-khiet')?.packs.map((k) => k.label)).toEqual(['Chai 500 ml', 'Thùng 24 chai'])
  })

  it('never reads brand, SKU, barcode or attributes (R27)', async () => {
    const before = await getCatalog()
    await sql`update products set brand = 'Lavie', attributes = '{"origin": "Đà Lạt"}' where slug = 'nuoc-suoi-tinh-khiet'`
    await sql`update product_variants set barcode = '8934588012112', attributes = '{"origin": "Đà Lạt"}' where product_id = 9`
    expect(await getCatalog()).toEqual(before)
  })

  it('reads a product’s origin and storage text, and leaves out the ones not entered (product-details R3, R4)', async () => {
    await sql`update products set origin = 'Đà Lạt' where slug = 'nuoc-suoi-tinh-khiet'`
    const { products } = await getCatalog()
    const water = products.find((p) => p.slug === 'nuoc-suoi-tinh-khiet')
    const juice = products.find((p) => p.slug === 'nuoc-ep-cam')
    expect(water?.origin).toBe('Đà Lạt')
    expect(water).not.toHaveProperty('storage')
    expect(juice?.storage).toBe('Bảo quản lạnh')
    expect(juice).not.toHaveProperty('origin')
  })
})

describe('the store’s open state (implement-admin-feature R39)', () => {
  afterEach(() => setStoreOpen(true))

  it('starts open, and stays as it was last set, for every connection to the database', async () => {
    expect(await isStoreOpen()).toBe(true)
    expect(await setStoreOpen(false)).toBe(false)
    const another = postgres(process.env.DATABASE_URL, { onnotice: false, max: 1 })
    const [row] = await another<{ open: boolean }[]>`select open from store_state`
    await another.end()
    expect(row.open).toBe(false)
    expect(await isStoreOpen()).toBe(false)
    expect(await setStoreOpen(true)).toBe(true)
  })

  it('holds exactly one row', async () => {
    await expect(sql`insert into store_state (id, open) values (true, false)`).rejects.toMatchObject({ code: '23505' })
    await expect(sql`insert into store_state (id, open) values (false, false)`).rejects.toMatchObject({ code: '23514' })
  })
})

describe('the three products the store sells (three-product-store)', () => {
  beforeEach(resetTestDatabase)
  // Other test files need the starting catalog.
  afterAll(resetTestDatabase)

  const release = () => migrate(TEST_DATABASE_URL)
  const names = async (table: 'products' | 'categories') =>
    (await sql<{ name: string }[]>`select name from ${sql(table)} order by position, id`).map((row) => row.name)
  const packId = async (sku: string) => (await sql<{ id: number }[]>`select id from product_variants where sku = ${sku}`)[0].id

  it('leaves three products with their packs and categories, and deletes the rest, renamed ones included (R1, R9)', async () => {
    await sql`update products set name = 'Tên mới', slug = 'ten-moi' where slug = 'khoai-tay-chien-vi-tao-bien'`
    const [soda] = (await getCatalog()).products.filter((p) => p.slug === 'soda-chanh')
    await release()
    const { categories, products } = await getCatalog()
    expect(products[0]).toEqual(soda)
    expect(products.map((p) => [p.name, p.categorySlug, p.subcategorySlug, p.packs.map((k) => `${k.label}: ${k.price}, ${k.stock}`)])).toEqual([
      ['Soda chanh', 'nuoc-uong', 'nuoc-co-ga', ['Lon 330 ml: 10000, 100', 'Lốc 6 lon: 56000, 100']],
      ['Dừa tươi', 'trai-cay', 'trai-cay-tuoi', ['1 quả: 20000, 100']],
      ['Hoa tươi', 'lam-vuon-nong-trai', 'hoa-cay-canh', ['1 bó: 50000, 100']],
    ])
    expect(categories.map((c) => [c.name, c.subcategories.map((s) => s.name)])).toEqual([
      ['Nước uống', ['Nước có ga']],
      ['Trái cây', ['Trái cây tươi']],
      ['Làm vườn & Nông trại', ['Hoa & cây cảnh']],
    ])
    expect(await names('products')).toHaveLength(3)
    expect(await names('categories')).toHaveLength(6)
    expect(await sql`select id from product_variants`).toHaveLength(4)
  })

  it('keeps a product added in the admin pages, with its category (R9)', async () => {
    await sql`insert into products (category_id, name, slug, position) values (7, 'Kẹo dừa', 'keo-dua', 25)`
    await release()
    expect(await names('products')).toEqual(['Soda chanh', 'Kẹo dừa', 'Dừa tươi', 'Hoa tươi'])
    expect(await names('categories')).toEqual(expect.arrayContaining(['Đồ ăn vặt', 'Kẹo']))
    expect(await names('categories')).toHaveLength(8)
  })

  it('happens once, so a price changed afterwards stays (R3)', async () => {
    await release()
    await sql`update product_variants set price = 25000 where sku = 'dua-tuoi-1-qua'`
    await release()
    expect((await getCatalog()).products[1].packs[0].price).toBe(25000)
  })

  it('takes the deleted products out of carts, and leaves an order for one readable and able to be cancelled (R4, R9)', async () => {
    const shopper = randomUUID()
    const biscuits = await packId('banh-quy-bo-hop-454g')
    await setLine(shopper, biscuits, 2)
    const form = { ...EMPTY, name: 'Nguyễn Thị Lan', phone: '090 123 4567', street: '12 Lê Lợi', ward: 'Phường Bến Nghé', province: 'TP. Hồ Chí Minh' }
    const placed = await createOrder(shopper, form, [{ packId: biscuits, price: 89000 }])
    if (placed === 'closed' || !('code' in placed)) throw new Error('The order was not placed')
    const before = await getOrder(placed.code)
    await setLine(shopper, biscuits, 1)
    await setLine(shopper, await packId('soda-chanh-lon-330ml'), 3)

    await release()
    expect((await readCart(shopper)).map((l) => [l.pack.label, l.qty])).toEqual([['Lon 330 ml', 3]])
    const after = await getOrder(placed.code)
    expect(after).toEqual(before)
    expect((await setOrderStatus(after!.number, 'new', 'cancelled'))?.order.status).toBe('cancelled')
  })
})
