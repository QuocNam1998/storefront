// @vitest-environment node
import { randomUUID } from 'node:crypto'
import { afterAll, afterEach, describe, expect, it } from 'vitest'
import { readCart, setLine } from '@/lib/carts'
import { EMPTY } from '@/lib/checkout'
import { sql } from '@/lib/db'
import { createOrder, getOrder, getOrderByNumber, listOrders, setOrderStatus, type Order } from '@/lib/orders'
import type { OrderStatus } from '@/lib/store'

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
  await sql`update products set name = 'Nước suối tinh khiết', hidden = false where slug = 'nuoc-suoi-tinh-khiet'`
  await sql`update store_state set open = true`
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
    if (!(typeof result === 'object' && 'code' in result)) throw new Error(`Not placed: ${JSON.stringify(result)}`)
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
    expect(results.filter((r) => typeof r === 'object' && 'code' in r)).toHaveLength(1)
    expect(results.find((r) => typeof r === 'object' && 'problems' in r)).toMatchObject({ problems: [{ kind: 'short', left: 0 }] })
    expect(await stockOf(SIX_PACK)).toBe(0)
  })

  it('charges the catalog price, never one sent with the order, and places it once the new price is shown (R10, R29)', async () => {
    const shopper = await shopperWith([[BOTTLE, 2]])
    const result = await createOrder(shopper, FORM, [{ packId: await packId(BOTTLE), price: 1 }])
    expect(result).toMatchObject({ problems: [{ kind: 'price', price: 5000, was: 1 }], lines: [{ qty: 2, lineTotal: 10000 }] })
    expect(await ordersOf(shopper)).toBe(0)

    const retry = await createOrder(shopper, FORM, await shown(shopper))
    if (!(typeof retry === 'object' && 'code' in retry)) throw new Error('Not placed on retry')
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
    expect(typeof result === 'object' && 'lines' in result && result.lines.map((l) => l.pack.label)).toEqual(['Chai 500 ml'])
    expect(await ordersOf(shopper)).toBe(0)
  })

  it('stops the order when a product is hidden since checkout showed it (implement-admin-feature R18)', async () => {
    const shopper = await shopperWith([
      [BOTTLE, 1],
      ['banh-quy-bo-hop-454g', 1],
    ])
    const before = await shown(shopper)
    await sql`update products set hidden = true where slug = 'nuoc-suoi-tinh-khiet'`
    const result = await createOrder(shopper, FORM, before)
    expect(result).toMatchObject({ problems: [{ kind: 'gone', name: 'Nước suối tinh khiết', label: 'Chai 500 ml' }] })
    expect(await ordersOf(shopper)).toBe(0)
  })

  it('saves nothing while the store is closed, and a close waits for a transaction holding the store’s state, as an order does (implement-admin-feature R40)', async () => {
    const shopper = await shopperWith([[BOTTLE, 2]])
    const prices = await shown(shopper)
    await sql`update store_state set open = false`
    expect(await createOrder(shopper, FORM, prices)).toBe('closed')
    expect(await ordersOf(shopper)).toBe(0)
    expect(await stockOf(BOTTLE)).toBe(100)

    // createOrder reads the state this way first, so a close sent while an order is being placed waits for it to finish.
    await sql`update store_state set open = true`
    let closed = false
    let closing: Promise<unknown> = Promise.resolve()
    await sql.begin(async (tx) => {
      await tx`select open from store_state for share`
      closing = sql`update store_state set open = false`.then(() => (closed = true))
      await new Promise((resolve) => setTimeout(resolve, 200))
      expect(closed).toBe(false)
    })
    await closing
    expect(closed).toBe(true)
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
    if (!(typeof result === 'object' && 'code' in result)) throw new Error('Not placed')
    expect(result.code).toMatch(/^[A-Za-z0-9_-]{22}$/)
    expect(await getOrder(`${result.code.slice(0, -1)}${result.code.endsWith('A') ? 'B' : 'A'}`)).toBeNull()
    expect(await getOrder('THY-123456')).toBeNull()
  })

  it('gives a placed order the status new and cash on delivery (implement-admin-feature R25)', async () => {
    const shopper = await shopperWith([[BOTTLE, 1]])
    const result = await createOrder(shopper, FORM, await shown(shopper))
    if (!(typeof result === 'object' && 'code' in result)) throw new Error('Not placed')
    expect(await getOrder(result.code)).toMatchObject({ status: 'new', payment: 'cod' })
    await sql`update orders set status = 'shipping' where code = ${result.code}`
    expect(await getOrder(result.code)).toMatchObject({ status: 'shipping' })
  })

  it('shows each line as it was when ordered, whatever changes in the catalog after (R28)', async () => {
    const shopper = await shopperWith([[BOTTLE, 1]])
    const result = await createOrder(shopper, FORM, await shown(shopper))
    if (!(typeof result === 'object' && 'code' in result)) throw new Error('Not placed')
    await sql`update product_variants set price = 6000, is_active = false where sku = ${BOTTLE}`
    await sql`update products set name = 'Nước suối mới' where slug = 'nuoc-suoi-tinh-khiet'`
    expect((await getOrder(result.code))?.lines).toEqual([
      { name: 'Nước suối tinh khiết', slug: 'nuoc-suoi-tinh-khiet', packLabel: 'Chai 500 ml', qty: 1, unitPrice: 5000, lineTotal: 5000 },
    ])
  })

  it('finds the same order by its number for the admin pages, and nothing for an unknown number (implement-admin-feature R27)', async () => {
    const order = await placed([[BOTTLE, 2]])
    expect(await getOrderByNumber(order.number)).toEqual(order)
    expect(await getOrderByNumber('THY-000000')).toBeNull()
  })
})

/** Places an order for a new shopper and returns it as saved. */
async function placed(lines: [sku: string, qty: number][]): Promise<Order> {
  const shopper = await shopperWith(lines)
  const result = await createOrder(shopper, FORM, await shown(shopper))
  if (!(typeof result === 'object' && 'code' in result)) throw new Error(`Not placed: ${JSON.stringify(result)}`)
  const order = await getOrder(result.code)
  if (!order) throw new Error('Placed but not found')
  return order
}

describe('listOrders (implement-admin-feature R26, R33)', () => {
  const STATUSES: OrderStatus[] = ['new', 'confirmed', 'shipping', 'delivered', 'cancelled']

  // Orders straight into the table, the newest last, each a minute apart: number THY-9000NN and phone 091 000 00NN.
  async function insertOrders(count: number, status: (i: number) => OrderStatus = () => 'new') {
    const rows = Array.from({ length: count }, (_, i) => ({
      number: `THY-${900000 + i}`,
      code: `list-test-${i}`,
      shopper_id: randomUUID(),
      created_at: new Date(Date.UTC(2026, 11, 1) + i * 60_000),
      name: `Khách ${i}`,
      phone: `091 000 ${String(i).padStart(4, '0')}`,
      street: '12 Lê Lợi',
      ward: 'Phường Bến Nghé',
      province: 'TP. Hồ Chí Minh',
      status: status(i),
      subtotal: 5000,
      delivery: 20000,
      total: 25000,
    }))
    await sql`insert into orders ${sql(rows)}`
  }

  const numbersOf = async (args: Parameters<typeof listOrders>[0]) => (await listOrders(args)).orders.map((o) => o.number)

  // Each test starts from no orders at all, so it knows every order the list can show.
  afterEach(() => sql`delete from orders`)

  it('says there are no orders yet only when there are none at all', async () => {
    await sql`delete from orders`
    expect(await listOrders({ filter: 'open', q: '', page: 1 })).toEqual({ orders: [], older: false, noneYet: true })
    await insertOrders(1, () => 'delivered')
    expect(await listOrders({ filter: 'open', q: '', page: 1 })).toEqual({ orders: [], older: false, noneYet: false })
  })

  it('lists 60 orders as the newest 50, then the other 10, each with what its row shows', async () => {
    await sql`delete from orders`
    await insertOrders(60)
    const first = await listOrders({ filter: 'all', q: '', page: 1 })
    expect(first.orders).toHaveLength(50)
    expect(first.older).toBe(true)
    expect(first.orders[0]).toEqual({
      number: 'THY-900059',
      createdAt: '2026-12-01T00:59:00.000Z',
      name: 'Khách 59',
      phone: '091 000 0059',
      total: 25000,
      status: 'new',
    })
    expect(first.orders[49].number).toBe('THY-900010')
    const second = await listOrders({ filter: 'all', q: '', page: 2 })
    expect(second.orders.map((o) => o.number)).toEqual(Array.from({ length: 10 }, (_, i) => `THY-${900009 - i}`))
    expect(second.older).toBe(false)
  })

  it('filters to one status, to the open ones, or to all', async () => {
    await sql`delete from orders`
    await insertOrders(5, (i) => STATUSES[i])
    for (const [i, status] of STATUSES.entries()) expect(await numbersOf({ filter: status, q: '', page: 1 })).toEqual([`THY-${900000 + i}`])
    expect(await numbersOf({ filter: 'open', q: '', page: 1 })).toEqual(['THY-900002', 'THY-900001', 'THY-900000'])
    expect(await numbersOf({ filter: 'all', q: '', page: 1 })).toHaveLength(5)
  })

  it('finds an order by its number, by its digits, or by phone typed with or without spaces, within the filter', async () => {
    await sql`delete from orders`
    await insertOrders(12)
    for (const q of ['THY-900011', 'thy-900011', '900011', ' 900011 ', '0910000011', '091 000 0011'])
      expect(await numbersOf({ filter: 'all', q, page: 1 }), q).toEqual(['THY-900011'])
    expect(await numbersOf({ filter: 'delivered', q: '900011', page: 1 })).toEqual([])
    const none = await listOrders({ filter: 'all', q: 'THY-999999', page: 1 })
    expect(none).toEqual({ orders: [], older: false, noneYet: false })
    expect(await numbersOf({ filter: 'all', q: 'abc', page: 1 })).toEqual([])
  })
})

describe('setOrderStatus (implement-admin-feature R28, R29)', () => {
  it('moves an order one step at a time to Đã giao', async () => {
    const order = await placed([[BOTTLE, 1]])
    const steps: [OrderStatus, OrderStatus][] = [
      ['new', 'confirmed'],
      ['confirmed', 'shipping'],
      ['shipping', 'delivered'],
    ]
    for (const [from, to] of steps) {
      expect(await setOrderStatus(order.number, from, to)).toMatchObject({ order: { status: to }, stale: false })
    }
    expect(await stockOf(BOTTLE)).toBe(99)
  })

  it('refuses a move that isn’t one step forward or a cancel of an open order, and changes nothing', async () => {
    const order = await placed([[BOTTLE, 1]])
    const refused: [OrderStatus, OrderStatus][] = [
      ['new', 'shipping'],
      ['new', 'delivered'],
      ['confirmed', 'new'],
      ['delivered', 'cancelled'],
      ['cancelled', 'new'],
      ['new', 'new'],
    ]
    for (const [from, to] of refused) await expect(setOrderStatus(order.number, from, to), `${from} to ${to}`).rejects.toThrow()
    expect(await getOrderByNumber(order.number)).toEqual(order)
  })

  it('puts each line’s quantity back on its pack when cancelling, and nothing for a line whose pack is gone', async () => {
    await sql`update product_variants set stock = 30 where sku = ${SIX_PACK}`
    const order = await placed([
      [BOTTLE, 2],
      [SIX_PACK, 3],
    ])
    expect([await stockOf(BOTTLE), await stockOf(SIX_PACK)]).toEqual([98, 27])
    // A deleted pack leaves its order lines without a pack.
    await sql`update order_items set variant_id = null where variant_id = ${await packId(SIX_PACK)}`
    await setOrderStatus(order.number, 'new', 'confirmed')
    await setOrderStatus(order.number, 'confirmed', 'shipping')
    expect(await setOrderStatus(order.number, 'shipping', 'cancelled')).toMatchObject({ order: { status: 'cancelled' }, stale: false })
    expect([await stockOf(BOTTLE), await stockOf(SIX_PACK)]).toEqual([100, 27])
  })

  it('shows no one the cancelled status before the stock is back', async () => {
    const order = await placed([[BOTTLE, 2]])
    let cancelling: Promise<unknown> = Promise.resolve()
    await sql.begin(async (tx) => {
      // Holding the pack keeps the cancel from putting its stock back until this transaction ends.
      await tx`select stock from product_variants where sku = ${BOTTLE} for update`
      cancelling = setOrderStatus(order.number, 'new', 'cancelled')
      await new Promise((resolve) => setTimeout(resolve, 200))
      const [row] = await sql<{ status: string }[]>`select status from orders where number = ${order.number}`
      expect(row.status).toBe('new')
    })
    await cancelling
    expect((await getOrderByNumber(order.number))?.status).toBe('cancelled')
    expect(await stockOf(BOTTLE)).toBe(100)
  })

  it('changes nothing when the order was changed elsewhere, and returns it as it now is, marked stale', async () => {
    const order = await placed([[BOTTLE, 2]])
    await setOrderStatus(order.number, 'new', 'cancelled')
    expect(await setOrderStatus(order.number, 'new', 'confirmed')).toMatchObject({ order: { status: 'cancelled' }, stale: true })
    expect(await setOrderStatus(order.number, 'new', 'cancelled')).toMatchObject({ order: { status: 'cancelled' }, stale: true })
    expect(await stockOf(BOTTLE)).toBe(100)
  })

  it('returns nothing for an unknown order', async () => {
    expect(await setOrderStatus('THY-000000', 'new', 'confirmed')).toBeNull()
  })
})
