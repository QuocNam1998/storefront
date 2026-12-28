import type { Pack, Unit } from '@/data/catalog'

const money = new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND' })

/** Whole đồng, for example 12.000 ₫. */
export function formatPrice(dong: number): string {
  return money.format(dong)
}

export const DELIVERY_PROMISE = 'Giao hàng trong 2 giờ'
export const DELIVERY_FEE = 20000
export const FREE_DELIVERY_THRESHOLD = 300000
export const FREE_DELIVERY_RULE = `Miễn phí giao hàng cho đơn từ ${formatPrice(FREE_DELIVERY_THRESHOLD)}`

export function deliveryFee(subtotal: number): number {
  return subtotal >= FREE_DELIVERY_THRESHOLD ? 0 : DELIVERY_FEE
}

export function amountToFreeDelivery(subtotal: number): number {
  return Math.max(0, FREE_DELIVERY_THRESHOLD - subtotal)
}

export type StockLevel = 'in' | 'low' | 'out'

// The most of one pack a cart line can hold.
export const MAX_QTY = 99

/** A pack with this many or fewer left is low on stock. */
export const LOW_STOCK_LIMIT = 10

export const STOCK_TEXT: Record<StockLevel, string | null> = { in: null, low: 'Sắp hết hàng', out: 'Hết hàng' }

/** Said when a cart line already holds everything the pack has left (R6). */
export const STOCK_LIMIT_TEXT = 'Đã đạt số lượng còn trong kho'

/**
 * The hosts, besides the store itself, whose images the store shows (R21). Any other address shows the placeholder
 * and is never requested. The one here is the store's own Vercel Blob store, where product photos are kept (decision 0015).
 */
export const TRUSTED_IMAGE_HOSTS: string[] = ['onvutemzyeird21t.public.blob.vercel-storage.com']

/** The most a cart line can hold of a pack: what is left of it, and never more than 99 (R6). */
export function lineLimit(stock: number): number {
  return Math.min(stock, MAX_QTY)
}

export function stockLevel(stock: number): StockLevel {
  if (stock <= 0) return 'out'
  return stock <= LOW_STOCK_LIMIT ? 'low' : 'in'
}

const UNIT_PRICE_BASE: Record<Unit, number> = { g: 100, ml: 1000, item: 1 }

/** Price per 100 g, per litre or per item, in whole đồng. */
export function unitPrice(pack: Pick<Pack, 'price' | 'amount' | 'unit'>): number {
  return Math.round((pack.price / pack.amount) * UNIT_PRICE_BASE[pack.unit])
}

/** For example 23.077 ₫/100 g, 9.333 ₫/L or 7.900 ₫/cuộn. */
export function formatUnitPrice(pack: Pack): string {
  const per = { g: '100 g', ml: 'L', item: pack.itemLabel ?? 'cái' }[pack.unit]
  return `${formatPrice(unitPrice(pack))}/${per}`
}

/** How much a deal takes off its old price, as a whole percent. 0 when the pack isn't on a deal. */
export function discountPercent(pack: Pick<Pack, 'price' | 'wasPrice'>): number {
  if (!pack.wasPrice) return 0
  return Math.round(((pack.wasPrice - pack.price) / pack.wasPrice) * 100)
}

export type OrderStatus = 'new' | 'confirmed' | 'shipping' | 'delivered' | 'cancelled'

export const ORDER_STATUS: Record<OrderStatus, string> = {
  new: 'Mới',
  confirmed: 'Đã xác nhận',
  shipping: 'Đang giao',
  delivered: 'Đã giao',
  cancelled: 'Đã hủy',
}

/** The delivery promise holds only until the order is on its way (R31). */
export function keepsDeliveryPromise(status: OrderStatus): boolean {
  return status === 'new' || status === 'confirmed'
}

export type Payment = 'cod'

export const PAYMENT_TEXT: Record<Payment, string> = { cod: 'Thanh toán khi nhận hàng (COD)' }

/** Orders still on their way to the shopper: the orders page's starting filter (R26). */
export const OPEN_STATUSES: OrderStatus[] = ['new', 'confirmed', 'shipping']

const FORWARD: Partial<Record<OrderStatus, OrderStatus>> = { new: 'confirmed', confirmed: 'shipping', shipping: 'delivered' }

/** The one step forward from this status, or null once it's delivered or cancelled (R28). */
export function nextStatus(status: OrderStatus): OrderStatus | null {
  return FORWARD[status] ?? null
}

const orderTime = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Asia/Ho_Chi_Minh',
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
})

/** When an order was placed, in Vietnam time, for example 14/12/2026 09:05. Put together piece by piece, so the server and the browser always write it the same way (R26). */
export function formatOrderTime(iso: string): string {
  const part = Object.fromEntries(orderTime.formatToParts(new Date(iso)).map((p) => [p.type, p.value]))
  return `${part.day}/${part.month}/${part.year} ${part.hour}:${part.minute}`
}
