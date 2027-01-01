// @vitest-environment node
import { randomUUID } from 'node:crypto'
import { afterAll, afterEach, describe, expect, it } from 'vitest'
import { moveOldCart, readCart, setLine } from '@/lib/carts'
import { sql } from '@/lib/db'

afterAll(() => sql.end())

// These tests change packs, so each one puts the starting catalog back.
afterEach(async () => {
  await sql`update product_variants set is_active = true, sold_by = 'each'`
  await sql`update products set hidden = false`
  await sql`update store_state set open = true`
  await sql`update product_variants set stock = 100 where sku = 'nuoc-suoi-tinh-khiet-chai-500ml'`
})

async function packId(sku: string): Promise<number> {
  const [row] = await sql<{ id: number }[]>`select id from product_variants where sku = ${sku}`
  return row.id
}

const BOTTLE = 'nuoc-suoi-tinh-khiet-chai-500ml'
const CRATE = 'nuoc-suoi-tinh-khiet-thung-24-chai'

describe('setLine and readCart', () => {
  it('keep one line per pack, in the order added, with what the cart shows of it (R8)', async () => {
    const shopper = randomUUID()
    await setLine(shopper, await packId(CRATE), 1)
    await setLine(shopper, await packId(BOTTLE), 2)
    await setLine(shopper, await packId(BOTTLE), 3)
    const lines = await readCart(shopper)
    expect(lines.map((l) => [l.pack.label, l.qty])).toEqual([
      ['Thùng 24 chai', 1],
      ['Chai 500 ml', 3],
    ])
    expect(lines[0]).toMatchObject({
      product: { name: 'Nước suối tinh khiết', slug: 'nuoc-suoi-tinh-khiet', categorySlug: 'nuoc-uong', subcategorySlug: 'nuoc-suoi', image: null },
      pack: { price: 99000, wasPrice: 115000, stock: 100 },
      lineTotal: 99000,
    })
  })

  it('hold more than 99 when they are in stock (type-quantity R11), take a line out at 0, and keep each shopper’s cart apart', async () => {
    const [shopper, other] = [randomUUID(), randomUUID()]
    const bottle = await packId(BOTTLE)
    await sql`update product_variants set stock = 500 where id = ${bottle}`
    await setLine(shopper, bottle, 150)
    expect((await readCart(shopper))[0].qty).toBe(150)
    expect(await readCart(other)).toEqual([])
    await setLine(shopper, bottle, 0)
    expect(await readCart(shopper)).toEqual([])
  })

  it('cap a line at what the pack has left, and never add a pack with none left (R6)', async () => {
    const shopper = randomUUID()
    await sql`update product_variants set stock = 5 where sku = ${BOTTLE}`
    await setLine(shopper, await packId(BOTTLE), 8)
    await setLine(shopper, await packId('dau-goi-chai-650ml'), 1)
    expect((await readCart(shopper)).map((l) => [l.pack.label, l.qty])).toEqual([['Chai 500 ml', 5]])
  })

  it('never add a pack that isn’t for sale (R25, R26)', async () => {
    const shopper = randomUUID()
    await sql`update product_variants set is_active = false where sku = ${CRATE}`
    await sql`update product_variants set sold_by = 'weight' where sku = ${BOTTLE}`
    await setLine(shopper, await packId(CRATE), 1)
    await setLine(shopper, await packId(BOTTLE), 1)
    expect(await readCart(shopper)).toEqual([])
  })

  it('drop a line for good once its pack is no longer for sale (R25)', async () => {
    const shopper = randomUUID()
    await setLine(shopper, await packId(CRATE), 1)
    await sql`update product_variants set is_active = false where sku = ${CRATE}`
    expect(await readCart(shopper)).toEqual([])
    await sql`update product_variants set is_active = true where sku = ${CRATE}`
    expect(await readCart(shopper)).toEqual([])
  })

  it('never add a pack of a hidden product, and drop a line once its product is hidden (implement-admin-feature R18)', async () => {
    const [shopper, other] = [randomUUID(), randomUUID()]
    await setLine(shopper, await packId(CRATE), 1)
    await sql`update products set hidden = true where slug = 'nuoc-suoi-tinh-khiet'`
    await setLine(other, await packId(BOTTLE), 1)
    expect(await readCart(other)).toEqual([])
    expect(await readCart(shopper)).toEqual([])
    await sql`update products set hidden = false where slug = 'nuoc-suoi-tinh-khiet'`
    expect(await readCart(shopper)).toEqual([])
  })

  it('leave out a line no longer for sale while the store is closed, and drop it once it’s open (implement-admin-feature R40)', async () => {
    const shopper = randomUUID()
    await setLine(shopper, await packId(BOTTLE), 1)
    await setLine(shopper, await packId(CRATE), 1)
    await sql`update product_variants set is_active = false where sku = ${CRATE}`
    await sql`update store_state set open = false`
    expect((await readCart(shopper)).map((l) => l.pack.label)).toEqual(['Chai 500 ml'])
    const [kept] = await sql<{ count: number }[]>`select count(*)::int as count from cart_items where shopper_id = ${shopper}`
    expect(kept.count).toBe(2)
    await sql`update store_state set open = true`
    await sql`update product_variants set is_active = true where sku = ${CRATE}`
    expect((await readCart(shopper)).map((l) => l.pack.label)).toEqual(['Chai 500 ml', 'Thùng 24 chai'])
    await sql`update product_variants set is_active = false where sku = ${CRATE}`
    await readCart(shopper)
    const [left] = await sql<{ count: number }[]>`select count(*)::int as count from cart_items where shopper_id = ${shopper}`
    expect(left.count).toBe(1)
  })

  it('drop a line whose product was deleted (R8)', async () => {
    const shopper = randomUUID()
    const [product] = await sql<{ id: number }[]>`
      insert into products (category_id, name, slug, position) values (8, 'Nước thử', 'nuoc-thu', 25) returning id`
    const [pack] = await sql<{ id: number }[]>`
      insert into product_variants (product_id, sku, pack_size, pack_unit, label, price, stock, position)
      values (${product.id}, 'nuoc-thu-chai', 500, 'ml', 'Chai', 5000, 10, 1) returning id`
    await setLine(shopper, pack.id, 1)
    expect(await readCart(shopper)).toHaveLength(1)
    await sql`delete from products where id = ${product.id}`
    expect(await readCart(shopper)).toEqual([])
  })
})

describe('moveOldCart (R9)', () => {
  it('keeps lines that match a pack for sale by product id and SKU, and drops the rest', async () => {
    const shopper = randomUUID()
    await moveOldCart(shopper, [
      { productId: 'p09', packId: 'chai-500ml', qty: 3 },
      { productId: 'p99', packId: 'chai-500ml', qty: 1 },
      { productId: 'p09', packId: 'thung-12-chai', qty: 1 },
      { productId: 'p03', packId: 'hop-454g', qty: 1 },
    ])
    const lines = await readCart(shopper)
    expect(lines.map((l) => [l.product.name, l.pack.label, l.qty])).toEqual([
      ['Bánh quy bơ', 'Hộp 454 g', 1],
      ['Nước suối tinh khiết', 'Chai 500 ml', 3],
    ])
  })

  it('cuts a line to what is in stock, and drops it when none is left', async () => {
    const shopper = randomUUID()
    await sql`update product_variants set stock = 2 where sku = ${BOTTLE}`
    await moveOldCart(shopper, [
      { productId: 'p09', packId: 'chai-500ml', qty: 3 },
      { productId: 'p22', packId: 'chai-650ml', qty: 1 },
    ])
    expect((await readCart(shopper)).map((l) => [l.pack.label, l.qty])).toEqual([['Chai 500 ml', 2]])
  })
})
