'use client'

import Link from 'next/link'
import { OrderTotals } from '@/components/OrderTotals'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import type { Order } from '@/lib/orders'
import { DELIVERY_PROMISE, formatPrice, keepsDeliveryPromise, ORDER_STATUS, PAYMENT_TEXT } from '@/lib/store'

function ContinueShopping() {
  return (
    <Button asChild size="xl" className="mt-8">
      <Link href="/">Tiếp tục mua sắm</Link>
    </Button>
  )
}

/** For a link with an unknown or altered code, including the old /order/THY-… links (R30). */
export function OrderNotFound() {
  return (
    <div className="mx-auto max-w-7xl px-4 pt-8 sm:px-6">
      <h1 className="text-3xl font-semibold sm:text-4xl">Không tìm thấy đơn hàng</h1>
      <p className="mt-4 max-w-md text-lg">Đường dẫn này không khớp với đơn hàng nào. Hãy kiểm tra lại đường dẫn.</p>
      <ContinueShopping />
    </div>
  )
}

export function OrderConfirmation({ order }: { order: Order }) {
  return (
    <div className="mx-auto max-w-7xl px-4 pt-8 sm:px-6">
      <h1 className="text-3xl font-semibold sm:text-4xl">Cảm ơn {order.name}!</h1>
      <p className="mt-2 text-lg">
        Mã đơn hàng <span className="font-semibold">{order.number}</span>{' '}
        <Badge variant="outline" className="h-auto px-2.5 align-middle text-sm">
          {ORDER_STATUS[order.status]}
        </Badge>
      </p>
      {keepsDeliveryPromise(order.status) && <p className="mt-1 text-lg">{DELIVERY_PROMISE}.</p>}

      <div className="mt-8 grid items-start gap-8 md:grid-cols-[1fr_22rem]">
        <section aria-label="Giao đến" className="space-y-1 rounded-2xl border border-line bg-surface p-5">
          <h2 className="mb-2 font-semibold">Giao đến</h2>
          <p>{order.name}</p>
          <p className="tabular-nums">{order.phone}</p>
          <p>{[order.street, order.ward, order.province].join(', ')}</p>
          {order.note && <p className="text-ink-soft">Ghi chú: {order.note}</p>}
          <p className="pt-3 text-ink-soft">{PAYMENT_TEXT[order.payment]}</p>
        </section>

        <section aria-label="Đơn hàng" className="rounded-2xl border border-line bg-surface p-5">
          <h2 className="font-semibold">Đơn hàng</h2>
          <ul className="mt-4 space-y-3">
            {order.lines.map((l) => (
              <li key={`${l.slug}|${l.packLabel}`} className="flex justify-between gap-4 text-sm">
                <span>
                  <span className="font-medium">
                    {l.qty} × {l.name}
                  </span>
                  <span className="block text-ink-soft">{l.packLabel}</span>
                </span>
                <span className="tabular-nums">{formatPrice(l.lineTotal)}</span>
              </li>
            ))}
          </ul>
          <OrderTotals subtotal={order.subtotal} delivery={order.delivery} />
        </section>
      </div>

      <ContinueShopping />
    </div>
  )
}
