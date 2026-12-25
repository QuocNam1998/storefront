// @vitest-environment node
import { randomUUID } from 'node:crypto'
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { changeCart, loadCart, placeOrder } from '@/lib/actions'
import { setLine } from '@/lib/carts'
import { EMPTY } from '@/lib/checkout'
import { setStoreOpen, sql } from '@/lib/db'

// The browser's shopper cookie, as each test sets it.
const jar = vi.hoisted(() => ({ shopper: undefined as string | undefined }))
vi.mock('next/headers', () => ({
  cookies: async () => ({
    get: (name: string) => (name === 'thy-shopper' && jar.shopper ? { name, value: jar.shopper } : undefined),
    set: (_name: string, value: string) => {
      jar.shopper = value
    },
  }),
}))

afterAll(() => sql.end())
beforeEach(async () => {
  jar.shopper = randomUUID()
  await setStoreOpen(false)
})
afterEach(() => setStoreOpen(true))

const FORM = { ...EMPTY, name: 'Nguyễn Thị Lan', phone: '090 123 4567', street: '12 Lê Lợi', ward: 'Phường Bến Nghé', province: 'TP. Hồ Chí Minh' }

async function packOf(sku: string): Promise<{ id: number; stock: number; price: number }> {
  const [row] = await sql<{ id: number; stock: number; price: number }[]>`select id, stock, coalesce(deal_price, price) as price from product_variants where sku = ${sku}`
  return row
}

async function cartRows(shopper: string) {
  return sql<{ variant_id: number; qty: number }[]>`select variant_id, qty from cart_items where shopper_id = ${shopper} order by variant_id`
}

describe('shopper actions while the store is closed (implement-admin-feature R40)', () => {
  it('changeCart answers closed and leaves the cart as it was', async () => {
    const bottle = await packOf('nuoc-suoi-tinh-khiet-chai-500ml')
    const shopper = jar.shopper ?? ''
    await setLine(shopper, bottle.id, 2)
    expect(await changeCart(bottle.id, 5)).toBe('closed')
    expect(await changeCart(bottle.id, 0)).toBe('closed')
    expect(await cartRows(shopper)).toEqual([{ variant_id: bottle.id, qty: 2 }])
  })

  it('changeCart gives a browser with no shopper cookie none', async () => {
    jar.shopper = undefined
    expect(await changeCart((await packOf('nuoc-suoi-tinh-khiet-chai-500ml')).id, 1)).toBe('closed')
    expect(jar.shopper).toBeUndefined()
  })

  it('placeOrder answers closed, saves no order, and leaves the stock and cart as they were', async () => {
    const bottle = await packOf('nuoc-suoi-tinh-khiet-chai-500ml')
    const shopper = jar.shopper ?? ''
    await setLine(shopper, bottle.id, 2)
    expect(await placeOrder(FORM, [{ packId: bottle.id, price: bottle.price }])).toBe('closed')
    const [orders] = await sql<{ count: number }[]>`select count(*)::int as count from orders where shopper_id = ${shopper}`
    expect(orders.count).toBe(0)
    expect((await packOf('nuoc-suoi-tinh-khiet-chai-500ml')).stock).toBe(bottle.stock)
    expect(await cartRows(shopper)).toEqual([{ variant_id: bottle.id, qty: 2 }])
  })

  it('loadCart says the store is closed and doesn’t move a cart the old store saved in the browser', async () => {
    jar.shopper = undefined
    const old = [{ productId: 'p09', packId: 'chai-500ml', qty: 3 }]
    expect(await loadCart(old)).toEqual({ lines: [], open: false })
    expect(jar.shopper).toBeUndefined()
    await setStoreOpen(true)
    const loaded = await loadCart(old)
    expect(loaded.open).toBe(true)
    expect(loaded.lines.map((l) => [l.pack.label, l.qty])).toEqual([['Chai 500 ml', 3]])
  })
})
