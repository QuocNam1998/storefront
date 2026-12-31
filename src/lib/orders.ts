import { randomBytes } from 'node:crypto'
import type { Fragment, TransactionSql } from 'postgres'
import { readCart, type CartLine } from '@/lib/carts'
import { OTHER, type Form, type Problem } from '@/lib/checkout'
import { forSale, sql, withTimeout } from '@/lib/db'
import { deliveryFee, nextStatus, OPEN_STATUSES, ORDER_STATUS, type OrderStatus, type Payment } from '@/lib/store'

export interface OrderLine {
  name: string
  slug: string
  packLabel: string
  qty: number
  unitPrice: number
  lineTotal: number
}

export interface Order {
  number: string
  createdAt: string
  name: string
  phone: string
  email: string | null
  street: string
  ward: string
  province: string
  note: string | null
  payment: Payment
  status: OrderStatus
  lines: OrderLine[]
  subtotal: number
  delivery: number
  total: number
}

/** The price checkout showed for a pack, so a price that has changed since stops the order (R29). */
export interface ShownPrice {
  packId: number
  price: number
}

/** The order's code for its link, or why it wasn't placed and the cart as it now is, or that the store is closed. */
export type PlaceResult = { code: string } | { problems: Problem[]; lines: CartLine[] } | 'closed'

interface LockedLine {
  pack_id: number
  qty: number
  added_at: Date
  product_name: string
  product_slug: string
  label: string
  price: number
  deal_price: number | null
  stock: number
  for_sale: boolean
}

const priceOf = (line: LockedLine) => line.deal_price ?? line.price

function problemWith(line: LockedLine, shown: Map<number, number>): Problem | null {
  const about = { name: line.product_name, label: line.label }
  if (!line.for_sale) return { kind: 'gone', ...about }
  if (line.qty > line.stock) return { kind: 'short', ...about, left: line.stock }
  const was = shown.get(line.pack_id) ?? priceOf(line)
  if (!shown.has(line.pack_id) || was !== priceOf(line)) return { kind: 'price', ...about, price: priceOf(line), was }
  return null
}

/** Saves the order with its own copy of each line, takes the stock off and empties the cart (R10, R28). */
async function save(tx: TransactionSql, shopperId: string, form: Form, lines: LockedLine[]): Promise<string> {
  const code = randomBytes(16).toString('base64url')
  const subtotal = lines.reduce((sum, l) => sum + priceOf(l) * l.qty, 0)
  const delivery = deliveryFee(subtotal)
  const province = form.province === OTHER ? form.otherProvince.trim() : form.province
  const [order] = await tx<{ id: number }[]>`
    insert into orders (code, shopper_id, name, phone, email, street, ward, province, note, subtotal, delivery, total)
    values (${code}, ${shopperId}, ${form.name.trim()}, ${form.phone.trim()}, ${form.email.trim() || null}, ${form.street.trim()},
      ${form.ward.trim()}, ${province}, ${form.note.trim() || null}, ${subtotal}, ${delivery}, ${subtotal + delivery})
    returning id`
  const items = lines.map((l, i) => ({
    order_id: order.id,
    position: i + 1,
    variant_id: l.pack_id,
    product_name: l.product_name,
    product_slug: l.product_slug,
    pack_label: l.label,
    unit_price: priceOf(l),
    qty: l.qty,
    line_total: priceOf(l) * l.qty,
  }))
  await tx`insert into order_items ${tx(items)}`
  for (const l of lines) await tx`update product_variants set stock = stock - ${l.qty} where id = ${l.pack_id}`
  await tx`delete from cart_items where shopper_id = ${shopperId}`
  return code
}

/**
 * Places the shopper's cart as an order, working out every price and total from the catalog (R10). Either every line
 * is in stock, for sale and at the price checkout showed, and the order is saved as the stock is taken off, or nothing
 * changes and every problem comes back (R7, R25, R29). Two orders for the last packs never both get them. While the
 * store is closed nothing is saved, and once closing it has returned no order can take stock (decision 0014).
 */
export async function createOrder(shopperId: string, form: Form, shown: ShownPrice[]): Promise<PlaceResult> {
  const prices = new Map(shown.map((s) => [s.packId, s.price]))
  const result = await withTimeout(
    sql.begin(async (tx): Promise<{ code: string } | { problems: Problem[] } | 'closed'> => {
      // Shared, so orders don't wait for each other, but closing the store waits for this one and this one for a close.
      const [state] = await tx<{ open: boolean }[]>`select open from store_state for share`
      if (!state.open) return 'closed'
      // Locked in pack order, so two orders for the same packs wait for each other instead of deadlocking.
      const locked = await tx<LockedLine[]>`
        select v.id as pack_id, c.qty, c.added_at, p.name as product_name, p.slug as product_slug, v.label, v.price,
          v.deal_price, v.stock, ${forSale()} as for_sale
        from cart_items c
        join product_variants v on v.id = c.variant_id
        join products p on p.id = v.product_id
        where c.shopper_id = ${shopperId}
        order by v.id
        for update of v`
      const lines = locked.toSorted((a, b) => a.added_at.getTime() - b.added_at.getTime() || a.pack_id - b.pack_id)
      const problems = lines.map((l) => problemWith(l, prices)).filter((p) => p !== null)
      if (lines.length === 0 || problems.length > 0) return { problems }
      return { code: await save(tx, shopperId, form, lines) }
    }),
  )
  if (result === 'closed' || 'code' in result) return result
  return { problems: result.problems, lines: await readCart(shopperId) }
}

interface OrderRow extends Omit<Order, 'createdAt' | 'lines'> {
  id: number
  created_at: Date
}

/** The one order matching this condition, with its lines as they were saved, or null. */
async function readOrder(match: Fragment): Promise<Order | null> {
  const [row] = await withTimeout(sql<OrderRow[]>`
    select id, number, created_at, name, phone, email, street, ward, province, note, payment, status, subtotal, delivery, total
    from orders where ${match}`)
  if (!row) return null
  const { id, created_at, ...order } = row
  const lines = await withTimeout(sql<OrderLine[]>`
    select product_name as name, product_slug as slug, pack_label as "packLabel", qty, unit_price as "unitPrice",
      line_total as "lineTotal"
    from order_items where order_id = ${id} order by position`)
  return { ...order, createdAt: created_at.toISOString(), lines: [...lines] }
}

/** The order with this link code, as it was when it was placed (R12, R28) apart from its status (R31), or null. */
export function getOrder(code: string): Promise<Order | null> {
  return readOrder(sql`code = ${code}`)
}

/** The order with this number, such as THY-100001, for the admin pages (implement-admin-feature R27), or null. */
export function getOrderByNumber(number: string): Promise<Order | null> {
  return readOrder(sql`number = ${number}`)
}

/** Which orders the orders page lists: the open ones, every one, or those in one status (R26). */
export type OrderFilter = OrderStatus | 'open' | 'all'

const ORDERS_PAGE_SIZE = 50

interface OrderRowSummary {
  number: string
  createdAt: string
  name: string
  phone: string
  total: number
  status: OrderStatus
}

export interface OrderList {
  orders: OrderRowSummary[]
  /** Whether there's a page of older orders after this one. */
  older: boolean
  /** Whether the store has no orders at all, so an empty list can say why (R33). */
  noneYet: boolean
}

function statusesFor(filter: OrderFilter): OrderStatus[] {
  if (filter === 'open') return OPEN_STATUSES
  if (filter === 'all') return Object.keys(ORDER_STATUS) as OrderStatus[]
  return [filter]
}

/**
 * One page of orders, newest first, 50 to a page (R26). A search matches the order number with or without THY-, or
 * the phone number, ignoring spaces and other marks in both.
 */
export async function listOrders({ filter, q, page }: { filter: OrderFilter; q: string; page: number }): Promise<OrderList> {
  const digits = q.replace(/\D/g, '')
  const search = q.trim() ? sql`and (number = ${`THY-${digits}`} or regexp_replace(phone, '[^0-9]', '', 'g') = ${digits})` : sql``
  const rows = await withTimeout(sql<(Omit<OrderRowSummary, 'createdAt'> & { created_at: Date })[]>`
    select number, created_at, name, phone, total, status from orders
    where status in ${sql(statusesFor(filter))} ${search}
    order by created_at desc, id desc
    limit ${ORDERS_PAGE_SIZE + 1} offset ${(page - 1) * ORDERS_PAGE_SIZE}`)
  const orders = rows.slice(0, ORDERS_PAGE_SIZE).map(({ created_at, ...row }) => ({ ...row, createdAt: created_at.toISOString() }))
  const noneYet = orders.length === 0 && (await withTimeout(sql`select 1 from orders limit 1`)).length === 0
  return { orders, older: rows.length > ORDERS_PAGE_SIZE, noneYet }
}

/** Whether an order may go from one status to the other: one step forward, or cancelled while still open (R28). */
function isAllowedMove(from: OrderStatus, to: OrderStatus): boolean {
  return to === nextStatus(from) || (to === 'cancelled' && OPEN_STATUSES.includes(from))
}

/**
 * Moves the order from the status the page showed to the next one. Cancelling puts each line's quantity back on its
 * pack's stock in the same transaction, and a line whose pack is gone puts nothing back (R28, R29). If the order is no
 * longer in that status, nothing changes and it comes back as it now is, marked stale. Null when there's no such order.
 */
export async function setOrderStatus(number: string, from: OrderStatus, to: OrderStatus): Promise<{ order: Order; stale: boolean } | null> {
  if (!isAllowedMove(from, to)) throw new Error(`Not an allowed move: ${from} to ${to}`)
  const changed = await withTimeout(
    sql.begin(async (tx) => {
      const [row] = await tx<{ id: number }[]>`update orders set status = ${to} where number = ${number} and status = ${from} returning id`
      if (!row) return false
      if (to === 'cancelled') {
        await tx`
          update product_variants v set stock = v.stock + back.qty
          from (select variant_id, sum(qty) as qty from order_items where order_id = ${row.id} group by variant_id) back
          where v.id = back.variant_id`
      }
      return true
    }),
  )
  const order = await getOrderByNumber(number)
  return order && { order, stale: !changed }
}
