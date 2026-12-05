import { randomBytes } from 'node:crypto'
import type { TransactionSql } from 'postgres'
import { readCart, type CartLine } from '@/lib/carts'
import { OTHER, type Form, type Problem } from '@/lib/checkout'
import { sql, withTimeout } from '@/lib/db'
import { deliveryFee } from '@/lib/store'

export interface OrderLine {
  name: string
  slug: string
  packLabel: string
  qty: number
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

/** The order's code for its link, or why it wasn't placed and the cart as it now is. */
export type PlaceResult = { code: string } | { problems: Problem[]; lines: CartLine[] }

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
 * changes and every problem comes back (R7, R25, R29). Two orders for the last packs never both get them.
 */
export async function createOrder(shopperId: string, form: Form, shown: ShownPrice[]): Promise<PlaceResult> {
  const prices = new Map(shown.map((s) => [s.packId, s.price]))
  const result = await withTimeout(
    sql.begin(async (tx): Promise<{ code: string } | { problems: Problem[] }> => {
      // Locked in pack order, so two orders for the same packs wait for each other instead of deadlocking.
      const locked = await tx<LockedLine[]>`
        select v.id as pack_id, c.qty, c.added_at, p.name as product_name, p.slug as product_slug, v.label, v.price,
          v.deal_price, v.stock, (v.is_active and v.sold_by = 'each') as for_sale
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
  if ('code' in result) return result
  return { problems: result.problems, lines: await readCart(shopperId) }
}

interface OrderRow extends Omit<Order, 'createdAt' | 'lines'> {
  created_at: Date
}

/** The order with this link code, as it was when it was placed (R12, R28), or null. */
export async function getOrder(code: string): Promise<Order | null> {
  const [row] = await withTimeout(sql<OrderRow[]>`
    select number, created_at, name, phone, email, street, ward, province, note, subtotal, delivery, total
    from orders where code = ${code}`)
  if (!row) return null
  const lines = await withTimeout(sql<OrderLine[]>`
    select product_name as name, product_slug as slug, pack_label as "packLabel", qty, line_total as "lineTotal"
    from order_items where order_id = (select id from orders where code = ${code}) order by position`)
  const { created_at, ...order } = row
  return { ...order, createdAt: created_at.toISOString(), lines: [...lines] }
}
