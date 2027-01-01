'use server'

import { randomUUID } from 'node:crypto'
import { cookies } from 'next/headers'
import { moveOldCart, readCart, setLine, type CartLine, type OldCartLine } from '@/lib/carts'
import { EMPTY, validate, type Form } from '@/lib/checkout'
import { isStoreOpen } from '@/lib/db'
import { createOrder, type PlaceResult, type ShownPrice } from '@/lib/orders'

const SHOPPER_COOKIE = 'thy-shopper'
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/
// Long enough that a cart is still there when the shopper comes back days or weeks later (R8).
const ONE_YEAR_S = 60 * 60 * 24 * 365
// The old store never let a line it saved in the browser go higher, so a line that does isn't one of its own.
const OLD_MAX_QTY = 99

/** The browser's random shopper id, if it has one yet. */
async function savedShopperId(): Promise<string | null> {
  const saved = (await cookies()).get(SHOPPER_COOKIE)?.value
  return saved && UUID.test(saved) ? saved : null
}

/**
 * The browser's shopper id, given to it the first time it changes its cart (R8). Not before: giving a browser its id
 * makes the server draw the page again, which costs a render on every first visit and loses a not found page's
 * "don't index" tag.
 */
async function shopperId(): Promise<string> {
  const saved = await savedShopperId()
  if (saved) return saved
  const jar = await cookies()
  const id = randomUUID()
  jar.set(SHOPPER_COOKIE, id, { httpOnly: true, sameSite: 'lax', secure: process.env.NODE_ENV === 'production', maxAge: ONE_YEAR_S, path: '/' })
  return id
}

function isOldLine(line: unknown): line is OldCartLine {
  const l = line as Partial<OldCartLine> | null
  return typeof l?.productId === 'string' && /^p\d{1,9}$/.test(l.productId) && typeof l.packId === 'string' && Number.isInteger(l.qty) && Number(l.qty) >= 1 && Number(l.qty) <= OLD_MAX_QTY
}

/**
 * The shopper's cart. A cart the browser saved before the cart moved to the server is moved first (R9), but only while
 * the store is open, and `open` tells the browser whether to keep it (implement-admin-feature R40).
 */
export async function loadCart(oldCart?: unknown): Promise<{ lines: CartLine[]; open: boolean }> {
  const found = Array.isArray(oldCart) ? oldCart.filter(isOldLine).slice(0, 100) : []
  // Read only when there is an old cart to move, so loading a cart costs no extra read on every page.
  const open = found.length > 0 ? await isStoreOpen() : true
  const old = open ? found : []
  const id = old.length > 0 ? await shopperId() : await savedShopperId()
  if (!id) return { lines: [], open }
  await moveOldCart(id, old)
  return { lines: await readCart(id), open }
}

/**
 * Sets one line's quantity, 0 taking it out, and returns the whole cart as the server now holds it. While the store is
 * closed nothing changes and the answer is 'closed' (implement-admin-feature R40).
 */
export async function changeCart(packId: number, qty: number): Promise<CartLine[] | 'closed'> {
  if (!Number.isInteger(packId) || !Number.isInteger(qty) || qty < 0) throw new Error('Not a cart change')
  if (!(await isStoreOpen())) return 'closed'
  const id = await shopperId()
  await setLine(id, packId, qty)
  return readCart(id)
}

/** The form as checkout sent it, or null if it isn't one: every field a string of a sensible length. */
function toForm(input: unknown): Form | null {
  const sent = (typeof input === 'object' && input !== null ? input : {}) as Record<string, unknown>
  const form = { ...EMPTY }
  for (const key of Object.keys(EMPTY) as (keyof Form)[]) {
    const value = sent[key]
    if (typeof value !== 'string' || value.length > 500) return null
    form[key] = value
  }
  return form
}

function isShownPrice(item: unknown): item is ShownPrice {
  const s = item as Partial<ShownPrice> | null
  return Number.isInteger(s?.packId) && Number.isInteger(s?.price)
}

/**
 * Places the shopper's cart as an order. The form is checked again here, and every price comes from the catalog: the
 * prices checkout showed only tell whether one has changed since (R10, R29). While the store is closed nothing is saved
 * and the answer is 'closed' (implement-admin-feature R40).
 */
export async function placeOrder(form: unknown, shown: unknown): Promise<PlaceResult> {
  const checked = toForm(form)
  if (!checked || Object.keys(validate(checked)).length > 0) throw new Error('Not a valid order form')
  const id = await savedShopperId()
  if (!id) return { problems: [], lines: [] }
  return createOrder(id, checked, Array.isArray(shown) ? shown.filter(isShownPrice) : [])
}
