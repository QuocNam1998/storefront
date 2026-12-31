// @vitest-environment node
import { put } from '@vercel/blob'
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import * as actions from '@/lib/admin-actions'
import { newSession } from '@/lib/admin-session'
import { isStoreOpen, setStoreOpen, sql } from '@/lib/db'

// The browser's cookie jar, as each test sets it.
const jar = vi.hoisted(() => ({ cookie: undefined as string | undefined }))
vi.mock('next/headers', () => ({
  cookies: async () => ({
    get: (name: string) => (name === 'thy-admin' && jar.cookie ? { name, value: jar.cookie } : undefined),
    set: () => {},
    delete: () => {},
  }),
}))

// Stands in for the photo store, so no test uploads anything.
vi.mock('@vercel/blob', () => ({ put: vi.fn() }))

beforeEach(() => {
  jar.cookie = undefined
})

// An order that exists while these tests run, so moving it would change it.
const THE_ORDER = 'THY-800001'
// An empty subcategory that exists while these tests run, so deleting it would work.
const EMPTY = 'admin-actions-test'
let emptyId = 0

beforeAll(async () => {
  await sql`
    insert into orders (number, code, shopper_id, name, phone, street, ward, province, subtotal, delivery, total)
    values (${THE_ORDER}, 'admin-actions-test', gen_random_uuid(), 'Nguyễn Thị Lan', '090 123 4567', '12 Lê Lợi',
      'Phường Bến Nghé', 'TP. Hồ Chí Minh', 5000, 20000, 25000)`
  ;[{ id: emptyId }] = await sql<{ id: number }[]>`insert into categories (parent_id, name, slug, position) values (2, 'Trống', ${EMPTY}, 99) returning id`
})
afterAll(async () => {
  await sql`delete from orders where number = ${THE_ORDER}`
  await sql`delete from categories where slug = ${EMPTY}`
  await sql.end()
})

const SEVEN_DAYS_AND_A_MINUTE_MS = (7 * 24 * 60 + 1) * 60 * 1000

const PACK_FORM = { label: 'Chai', size: '500', unit: 'ml', itemName: '', price: '4000', dealPrice: '', stock: '0', sku: 'doi-sku', barcode: '', forSale: false }

const PRODUCT_FORM = { name: 'Đổi tên', slug: 'doi-ten', subcategory: 'nuoc-suoi', description: '', origin: '', storage: '', brand: '', place: '1' }
/** A whole photo: a PNG of one pixel. */
const PNG = new Blob([Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64')])

/** A call that would change something for a signed-in browser, for every action that needs signing in. */
const CALLS: Record<string, () => Promise<unknown>> = {
  signOut: () => actions.signOut(),
  changeStoreOpen: () => actions.changeStoreOpen(false),
  moveOrder: () => actions.moveOrder(THE_ORDER, 'new', 'cancelled'),
  saveProductForm: () => actions.saveProductForm(9, PRODUCT_FORM, PNG),
  hideProduct: () => actions.hideProduct(9, true),
  savePackForm: () => actions.savePackForm(9, 11, PACK_FORM),
  movePack: () => actions.movePack(9, [13, 12, 11]),
  saveCategoryForm: () => actions.saveCategoryForm(11, true, { name: 'Đổi tên', slug: 'doi-ten', parent: 'do-an-vat' }),
  moveCategory: () => actions.moveCategory([3, 2, 1]),
  removeCategory: () => actions.removeCategory(emptyId),
}

/** Every table the admin actions can change, as text, so a test can tell whether any row changed. */
async function everything(): Promise<string> {
  const tables = ['store_state', 'categories', 'products', 'product_variants', 'orders', 'order_items', 'cart_items']
  const rows = await Promise.all(tables.map((t) => sql`select coalesce(json_agg(t order by t::text), '[]')::text as rows from ${sql(t)} t`))
  return rows.map(([r]) => r.rows).join('\n')
}

const redirected = { digest: expect.stringMatching(/^NEXT_REDIRECT;replace;\/admin\/sign-in;/) }

describe('admin actions without a valid sign-in (implement-admin-feature R4, R37)', () => {
  it('cover every action but signIn', () => {
    expect(Object.keys(actions).filter((name) => name !== 'signIn').sort()).toEqual(Object.keys(CALLS).sort())
  })

  for (const [name, call] of Object.entries(CALLS)) {
    it(`${name} sends the browser to sign in and changes nothing, with no cookie or an expired one`, async () => {
      const before = await everything()
      await expect(call()).rejects.toMatchObject(redirected)
      jar.cookie = newSession(Date.now() - SEVEN_DAYS_AND_A_MINUTE_MS)
      await expect(call()).rejects.toMatchObject(redirected)
      expect(await everything()).toBe(before)
      expect(put).not.toHaveBeenCalled()
    })
  }

  it('changeStoreOpen closes and reopens the store for a signed-in browser', async () => {
    jar.cookie = newSession()
    expect(await actions.changeStoreOpen(false)).toBe(false)
    expect(await isStoreOpen()).toBe(false)
    // A stale page asking to close again leaves it closed (R42).
    expect(await actions.changeStoreOpen(false)).toBe(false)
    expect(await actions.changeStoreOpen(true)).toBe(true)
    await setStoreOpen(true)
  })

  it('moveOrder moves an order for a signed-in browser, and refuses anything that isn’t a status', async () => {
    jar.cookie = newSession()
    expect(await actions.moveOrder(THE_ORDER, 'new', 'confirmed')).toMatchObject({ order: { status: 'confirmed' }, stale: false })
    await expect(actions.moveOrder(THE_ORDER, 'confirmed', 'toString')).rejects.toThrow('Not an order move')
    await expect(actions.moveOrder(1, 'confirmed', 'shipping')).rejects.toThrow('Not an order move')
    await sql`update orders set status = 'new' where number = ${THE_ORDER}`
  })

  it('savePackForm and movePack refuse anything that isn’t a pack form or a list of pack ids', async () => {
    jar.cookie = newSession()
    const before = await everything()
    await expect(actions.savePackForm(9, 11, { label: 'Chai' })).rejects.toThrow('Not a pack form')
    await expect(actions.savePackForm(9, 11, { ...PACK_FORM, forSale: 'yes' })).rejects.toThrow('Not a pack form')
    await expect(actions.movePack(9, [13, '12'])).rejects.toThrow('Not a pack order')
    expect(await everything()).toBe(before)
  })

  it('saveProductForm refuses a photo that isn’t keep, remove or a file (admin-image-feature R9)', async () => {
    jar.cookie = newSession()
    const before = await everything()
    for (const photo of ['https://anh.example.com/a.png', null, { size: 1 }]) {
      await expect(actions.saveProductForm(9, PRODUCT_FORM, photo)).rejects.toThrow('Not a product form')
    }
    expect(put).not.toHaveBeenCalled()
    expect(await everything()).toBe(before)
  })
})
