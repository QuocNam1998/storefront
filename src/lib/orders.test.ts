// @vitest-environment node
import { randomUUID } from 'node:crypto'
import { afterAll, afterEach, describe, expect, it } from 'vitest'
import { readCart, setLine } from '@/lib/carts'
import { EMPTY } from '@/lib/checkout'
import { sql } from '@/lib/db'
import { createOrder, getOrder } from '@/lib/orders'

afterAll(() => sql.end())

const BOTTLE = 'nuoc-suoi-tinh-khiet-chai-500ml'
const SIX_PACK = 'nuoc-suoi-tinh-khiet-loc-6-chai'
const CRATE = 'nuoc-suoi-tinh-khiet-thung-24-chai'

// These tests change the starting catalog, so each one puts it back.
afterEach(async () => {
  await sql`
    update product_variants set is_active = true, sold_by = 'each',
      stock = case sku when 'nuoc-dua-dong-hop-hop-330ml' then 5 when 'dau-goi-chai-650ml' then 0 else 100 end`
  await sql`update product_variants set price = 5000, deal_price = null where sku = ${BOTTLE}`
  await sql`update product_variants set price = 115000, deal_price = 99000 where sku = ${CRATE}`
  await sql`update products set name = 'Nước suối tinh khiết' where slug = 'nuoc-suoi-tinh-khiet'`
})

const FORM = { ...EMPTY, name: 'Nguyễn Thị Lan', phone: '090 123 4567', street: '12 Lê Lợi', ward: 'Phường Bến Nghé', province: 'TP. Hồ Chí Minh' }

async function packId(sku: string): Promise<number> {
  const [row] = await sql<{ id: number }[]>`select id from product_variants where sku = ${sku}`
  return row.id
}

async function stockOf(sku: string): Promise<number> {
  const [row] = await sql<{ stock: number }[]>`select stock from product_variants where sku = ${sku}`
  return row.stock
}

/** A new shopper whose cart holds these packs. */
async function shopperWith(lines: [sku: string, qty: number][]): Promise<string> {
  const shopper = randomUUID()
  for (const [sku, qty] of lines) await setLine(shopper, await packId(sku), qty)
  return shopper
}

/** The prices checkout would show for this shopper's cart right now. */
async function shown(shopper: string) {
  return (await readCart(shopper)).map((l) => ({ packId: l.packId, price: l.pack.price }))
}

async function ordersOf(shopper: string): Promise<number> {
  const [row] = await sql<{ count: number }[]>`select count(*)::int as count from orders where shopper_id = ${shopper}`
  return row.count
}

describe('createOrder', () => {
  it('saves the details, lines, totals and time, takes the stock off and empties the cart (R7, R10)', async () => {
    await sql`update product_variants set stock = 30 where sku = ${SIX_PACK}`
    const shopper = await shopperWith([
      [SIX_PACK, 1],
      [CRATE, 2],
    ])
    const before = Date.now()
    const result = await createOrder(shopper, { ...FORM, note: 'Gọi trước khi giao' }, await shown(shopper))
    if (!('code' in result)) throw new Error(`Not placed: ${JSON.stringify(result.problems)}`)
    const order = await getOrder(result.code)
    expect(order).toMatchObject({
      name: 'Nguyễn Thị Lan',
      phone: '090 123 4567',
      email: null,
      street: '12 Lê Lợi',
      ward: 'Phường Bến Nghé',
      province: 'TP. Hồ Chí Minh',
      note: 'Gọi trước khi giao',
      lines: [
        { name: 'Nước suối tinh khiết', slug: 'nuoc-suoi-tinh-khiet', packLabel: 'Lốc 6 chai', qty: 1, lineTotal: 28000 },
        { name: 'Nước suối tinh khiết', slug: 'nuoc-suoi-tinh-khiet', packLabel: 'Thùng 24 chai', qty: 2, lineTotal: 198000 },
      ],
      subtotal: 226000,
      delivery: 20000,
      total: 246000,
    })
    expect(Date.parse(order?.createdAt ?? '')).toBeGreaterThanOrEqual(before - 1000)
    expect(await stockOf(SIX_PACK)).toBe(29)
    expect(await stockOf(CRATE)).toBe(98)
    expect(await readCart(shopper)).toEqual([])
  })

  it('takes stock only off the pack ordered (R5)', async () => {
    await sql`update product_variants set stock = 0 where sku = ${BOTTLE}`
    await sql`update product_variants set stock = 50 where sku = ${CRATE}`
    const shopper = await shopperWith([[CRATE, 1]])
    expect(await createOrder(shopper, FORM, await shown(shopper))).toHaveProperty('code')
    expect(await stockOf(CRATE)).toBe(49)
    expect(await stockOf(BOTTLE)).toBe(0)
  })

  it('saves nothing and changes nothing when a line asks for more than is left, and says how many are (R7)', async () => {
    const shopper = await shopperWith([[CRATE, 3]])
    await sql`update product_variants set stock = 2 where sku = ${CRATE}`
    const result = await createOrder(shopper, FORM, await shown(shopper))
    expect(result).toMatchObject({ problems: [{ kind: 'short', name: 'Nước suối tinh khiết', label: 'Thùng 24 chai', left: 2 }] })
    expect(await ordersOf(shopper)).toBe(0)
    expect(await stockOf(CRATE)).toBe(2)
    expect((await readCart(shopper)).map((l) => l.qty)).toEqual([3])
  })

  it('gives the last pack to exactly one of two shoppers ordering at once (R7)', async () => {
    const [first, second] = [await shopperWith([[SIX_PACK, 1]]), await shopperWith([[SIX_PACK, 1]])]
    await sql`update product_variants set stock = 1 where sku = ${SIX_PACK}`
    const results = await Promise.all([first, second].map(async (s) => createOrder(s, FORM, await shown(s))))
    expect(results.filter((r) => 'code' in r)).toHaveLength(1)
    expect(results.find((r) => 'problems' in r)).toMatchObject({ problems: [{ kind: 'short', left: 0 }] })
    expect(await stockOf(SIX_PACK)).toBe(0)
  })

  it('charges the catalog price, never one sent with the order, and places it once the new price is shown (R10, R29)', async () => {
    const shopper = await shopperWith([[BOTTLE, 2]])
    const result = await createOrder(shopper, FORM, [{ packId: await packId(BOTTLE), price: 1 }])
    expect(result).toMatchObject({ problems: [{ kind: 'price', price: 5000, was: 1 }], lines: [{ qty: 2, lineTotal: 10000 }] })
    expect(await ordersOf(shopper)).toBe(0)

    const retry = await createOrder(shopper, FORM, await shown(shopper))
    if (!('code' in retry)) throw new Error('Not placed on retry')
    expect((await getOrder(retry.code))?.subtotal).toBe(10000)
  })

  it.each([
    ['goes up', 6000, null, 5000],
    ['goes down', 4000, null, 5000],
  ])('stops the order when a price %s since checkout showed it (R29)', async (_, price, deal, was) => {
    const shopper = await shopperWith([[BOTTLE, 1]])
    const before = await shown(shopper)
    await sql`update product_variants set price = ${price}, deal_price = ${deal} where sku = ${BOTTLE}`
    expect(await createOrder(shopper, FORM, before)).toMatchObject({ problems: [{ kind: 'price', price, was }] })
    expect(await ordersOf(shopper)).toBe(0)
    expect(await stockOf(BOTTLE)).toBe(100)
  })

  it('stops the order when a deal ends since checkout showed it (R29)', async () => {
    const shopper = await shopperWith([[CRATE, 1]])
    const before = await shown(shopper)
    await sql`update product_variants set deal_price = null where sku = ${CRATE}`
    expect(await createOrder(shopper, FORM, before)).toMatchObject({ problems: [{ kind: 'price', price: 115000, was: 99000 }] })
  })

  it('reports a price problem and a stock problem together (R29)', async () => {
    const shopper = await shopperWith([
      [BOTTLE, 1],
      [CRATE, 3],
    ])
    const before = await shown(shopper)
    await sql`update product_variants set price = 6000 where sku = ${BOTTLE}`
    await sql`update product_variants set stock = 2 where sku = ${CRATE}`
    const result = await createOrder(shopper, FORM, before)
    expect(result).toMatchObject({ problems: [{ kind: 'price', label: 'Chai 500 ml' }, { kind: 'short', label: 'Thùng 24 chai' }] })
  })

  it('stops the order when a pack is no longer for sale, and drops it from the cart (R25)', async () => {
    const shopper = await shopperWith([
      [BOTTLE, 1],
      [CRATE, 1],
    ])
    const before = await shown(shopper)
    await sql`update product_variants set is_active = false where sku = ${CRATE}`
    const result = await createOrder(shopper, FORM, before)
    expect(result).toMatchObject({ problems: [{ kind: 'gone', label: 'Thùng 24 chai' }] })
    expect('lines' in result && result.lines.map((l) => l.pack.label)).toEqual(['Chai 500 ml'])
    expect(await ordersOf(shopper)).toBe(0)
  })

  it('gives every order a number of THY- and 6 digits that no other order has, across 1,000 orders (R11)', { timeout: 60_000 }, async () => {
    await sql`update product_variants set stock = 100000 where sku = ${BOTTLE}`
    const shoppers: string[] = []
    for (let batch = 0; batch < 50; batch++) {
      const placed = await Promise.all(
        Array.from({ length: 20 }, async () => {
          const shopper = await shopperWith([[BOTTLE, 1]])
          await createOrder(shopper, FORM, await shown(shopper))
          return shopper
        }),
      )
      shoppers.push(...placed)
    }
    const numbers = await sql<{ number: string }[]>`select number from orders where shopper_id = any(${shoppers}::uuid[])`
    expect(numbers).toHaveLength(1000)
    expect(numbers.every((o) => /^THY-\d{6}$/.test(o.number))).toBe(true)
    expect(new Set(numbers.map((o) => o.number)).size).toBe(1000)
  })
})

describe('getOrder', () => {
  it('finds an order by a link code of 22 random characters, and nothing for any other code (R12)', async () => {
    const shopper = await shopperWith([[BOTTLE, 1]])
    const result = await createOrder(shopper, FORM, await shown(shopper))
    if (!('code' in result)) throw new Error('Not placed')
    expect(result.code).toMatch(/^[A-Za-z0-9_-]{22}$/)
    expect(await getOrder(`${result.code.slice(0, -1)}${result.code.endsWith('A') ? 'B' : 'A'}`)).toBeNull()
    expect(await getOrder('THY-123456')).toBeNull()
  })

  it('shows each line as it was when ordered, whatever changes in the catalog after (R28)', async () => {
    const shopper = await shopperWith([[BOTTLE, 1]])
    const result = await createOrder(shopper, FORM, await shown(shopper))
    if (!('code' in result)) throw new Error('Not placed')
    await sql`update product_variants set price = 6000, is_active = false where sku = ${BOTTLE}`
    await sql`update products set name = 'Nước suối mới' where slug = 'nuoc-suoi-tinh-khiet'`
    expect((await getOrder(result.code))?.lines).toEqual([
      { name: 'Nước suối tinh khiết', slug: 'nuoc-suoi-tinh-khiet', packLabel: 'Chai 500 ml', qty: 1, lineTotal: 5000 },
    ])
  })
})
