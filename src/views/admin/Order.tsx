'use client'

import { ChevronLeft } from 'lucide-react'
import Link from 'next/link'
import { useRef, useState, useTransition } from 'react'
import { ConfirmButton } from '@/components/admin/AdminControls'
import { OrderTotals } from '@/components/OrderTotals'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { moveOrder } from '@/lib/admin-actions'
import { SAVE_FAILED } from '@/lib/admin-forms'
import type { Order } from '@/lib/orders'
import { formatOrderTime, formatPrice, nextStatus, OPEN_STATUSES, ORDER_STATUS, PAYMENT_TEXT, type OrderStatus } from '@/lib/store'

const STALE = 'Đơn hàng vừa được cập nhật ở nơi khác.'

function Customer({ order }: { order: Order }) {
  return (
    <section aria-label="Khách hàng" className="space-y-1 rounded-2xl border border-line bg-surface p-5">
      <h2 className="mb-2 font-semibold">Khách hàng</h2>
      <p>{order.name}</p>
      <p className="tabular-nums">{order.phone}</p>
      {order.email && <p className="break-words">{order.email}</p>}
      <p>{[order.street, order.ward, order.province].join(', ')}</p>
      {order.note && <p className="text-ink-soft">Ghi chú: {order.note}</p>}
      <p className="pt-3 text-ink-soft">{PAYMENT_TEXT[order.payment]}</p>
    </section>
  )
}

function Lines({ order }: { order: Order }) {
  return (
    <section aria-label="Sản phẩm" className="rounded-2xl border border-line bg-surface p-5">
      <h2 className="font-semibold">Sản phẩm</h2>
      <ul className="mt-4 space-y-3">
        {order.lines.map((l) => (
          <li key={`${l.slug}|${l.packLabel}`} className="flex justify-between gap-4 text-sm">
            <span>
              <span className="font-medium">
                {l.qty} × {l.name}
              </span>
              <span className="block text-ink-soft">
                {l.packLabel} · <span className="tabular-nums">{formatPrice(l.unitPrice)}</span>
              </span>
            </span>
            <span className="tabular-nums">{formatPrice(l.lineTotal)}</span>
          </li>
        ))}
      </ul>
      <OrderTotals subtotal={order.subtotal} delivery={order.delivery} />
    </section>
  )
}

/** One order as the shopper entered it, with the controls that move it on or cancel it (R27, R28, R29). */
export function AdminOrder({ order: first }: { order: Order }) {
  const [order, setOrder] = useState(first)
  const [message, setMessage] = useState('')
  const [pending, startMoving] = useTransition()
  const status = useRef<HTMLHeadingElement>(null)
  const next = nextStatus(order.status)

  const move = (to: OrderStatus) => {
    if (pending) return
    setMessage('')
    startMoving(async () => {
      // Sends the status this page shows, so a change made in another tab first leaves the order alone (R29).
      const result = await moveOrder(order.number, order.status, to).catch(() => null)
      startMoving(() => {
        if (result) setOrder(result.order)
        setMessage(!result ? SAVE_FAILED : result.stale ? STALE : '')
      })
      // The control just used may be gone now, so the new status takes focus.
      status.current?.focus()
    })
  }

  return (
    <div className="mx-auto max-w-7xl px-4 pt-6 sm:px-6">
      <Link href="/admin/orders" className="inline-flex items-center gap-1 rounded-sm font-semibold text-sea hover:underline">
        <ChevronLeft aria-hidden="true" className="size-4" />
        Đơn hàng
      </Link>
      <h1 className="mt-3 text-3xl font-semibold">Đơn hàng {order.number}</h1>
      <p className="mt-1 text-ink-soft">
        Đặt lúc <span className="tabular-nums">{formatOrderTime(order.createdAt)}</span>
      </p>

      <section aria-label="Trạng thái" className="mt-6 rounded-2xl border border-line bg-surface p-5">
        <h2 ref={status} tabIndex={-1} className="flex items-center gap-3 rounded-sm font-semibold">
          Trạng thái{' '}
          <Badge variant="outline" className="h-auto px-2.5 text-sm">
            {ORDER_STATUS[order.status]}
          </Badge>
        </h2>
        {(next || OPEN_STATUSES.includes(order.status)) && (
          <div className="mt-4 flex flex-wrap items-center gap-3">
            {next && (
              <>
                <span className="text-ink-soft">Chuyển sang</span>
                <Button type="button" size="lg" aria-disabled={pending} onClick={() => move(next)} className="aria-disabled:opacity-60">
                  {ORDER_STATUS[next]}
                </Button>
              </>
            )}
            {OPEN_STATUSES.includes(order.status) && (
              <ConfirmButton
                label="Hủy đơn"
                cancel="Không"
                question={`Hủy đơn ${order.number}?`}
                detail="Số lượng trong đơn được trả lại kho. Đơn đã hủy không chuyển trạng thái được nữa."
                disabled={pending}
                onConfirm={() => move('cancelled')}
              />
            )}
          </div>
        )}
        <p role="status" className="mt-3 font-medium text-sea-deep empty:mt-0">
          {pending ? 'Đang lưu…' : message}
        </p>
      </section>

      <div className="mt-6 grid items-start gap-6 md:grid-cols-[1fr_22rem]">
        <Customer order={order} />
        <Lines order={order} />
      </div>
    </div>
  )
}
