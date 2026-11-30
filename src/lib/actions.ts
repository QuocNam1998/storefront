'use server'

import { randomUUID } from 'node:crypto'
import { cookies } from 'next/headers'
import { moveOldCart, readCart, setLine, type CartLine, type OldCartLine } from '@/lib/carts'
import { MAX_QTY } from '@/lib/store'

const SHOPPER_COOKIE = 'thy-shopper'
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/
// Long enough that a cart is still there when the shopper comes back days or weeks later (R8).
const ONE_YEAR_S = 60 * 60 * 24 * 365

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
  return typeof l?.productId === 'string' && /^p\d{1,9}$/.test(l.productId) && typeof l.packId === 'string' && Number.isInteger(l.qty) && Number(l.qty) >= 1 && Number(l.qty) <= MAX_QTY
}

/** The shopper's cart. A cart the browser saved before the cart moved to the server is moved first (R9). */
export async function loadCart(oldCart?: unknown): Promise<CartLine[]> {
  const old = Array.isArray(oldCart) ? oldCart.filter(isOldLine).slice(0, 100) : []
  const id = old.length > 0 ? await shopperId() : await savedShopperId()
  if (!id) return []
  await moveOldCart(id, old)
  return readCart(id)
}

/** Sets one line's quantity, 0 taking it out, and returns the whole cart as the server now holds it. */
export async function changeCart(packId: number, qty: number): Promise<CartLine[]> {
  if (!Number.isInteger(packId) || !Number.isInteger(qty) || qty < 0 || qty > MAX_QTY) throw new Error('Not a cart change')
  const id = await shopperId()
  await setLine(id, packId, qty)
  return readCart(id)
}
