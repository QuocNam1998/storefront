'use client'

import Form from 'next/form'
import Link from 'next/link'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import type { OrderFilter, OrderList } from '@/lib/orders'
import { formatOrderTime, formatPrice, ORDER_STATUS, type OrderStatus } from '@/lib/store'

const FILTERS: [OrderFilter, string][] = [['open', 'Đang xử lý'], ['all', 'Tất cả'], ...(Object.entries(ORDER_STATUS) as [OrderStatus, string][])]

/** The orders page's address for this filter, search and page, leaving out what's already the starting value (R26). */
function ordersAddress(filter: OrderFilter, q: string, page = 1): string {
  const params = new URLSearchParams()
  if (filter !== 'open') params.set('status', filter)
  if (q) params.set('q', q)
  if (page > 1) params.set('page', String(page))
  const query = params.toString()
  return query ? `/admin/orders?${query}` : '/admin/orders'
}

function OrderRows({ list }: { list: OrderList }) {
  if (list.orders.length === 0) {
    return <p className="mt-6 text-lg">{list.noneYet ? 'Chưa có đơn hàng nào.' : 'Không có đơn hàng nào phù hợp.'}</p>
  }
  return (
    <ul className="mt-6 divide-y divide-line overflow-hidden rounded-2xl border border-line bg-surface">
      {list.orders.map((o) => (
        <li key={o.number} className="relative px-4 py-3 hover:bg-mist">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            {/* The number is the link, and the whole row opens it. */}
            <Link href={`/admin/orders/${o.number}`} className="rounded-sm font-semibold text-sea after:absolute after:inset-0 hover:underline">
              {o.number}
            </Link>
            <Badge variant="outline">{ORDER_STATUS[o.status]}</Badge>
            <span className="ml-auto font-semibold tabular-nums">{formatPrice(o.total)}</span>
          </div>
          <p className="mt-1 text-sm text-ink-soft">
            <span className="tabular-nums">{formatOrderTime(o.createdAt)}</span> · {o.name} · <span className="tabular-nums">{o.phone}</span>
          </p>
        </li>
      ))}
    </ul>
  )
}

/** The orders list: filter by status, search by number or phone, and pages of 50 (R26, R33). */
export function Orders({ list, filter, q, page }: { list: OrderList; filter: OrderFilter; q: string; page: number }) {
  return (
    <div className="mx-auto max-w-7xl px-4 pt-8 sm:px-6">
      <h1 className="text-3xl font-semibold">Đơn hàng</h1>

      <nav aria-label="Lọc theo trạng thái" className="mt-6">
        <ul className="flex flex-wrap gap-2">
          {FILTERS.map(([value, label]) => (
            <li key={value}>
              <Link
                href={ordersAddress(value, q)}
                aria-current={value === filter ? 'true' : undefined}
                className="block rounded-lg border border-line bg-surface px-3 py-1.5 text-sm font-medium hover:bg-mist aria-[current=true]:border-sea aria-[current=true]:bg-sea/10 aria-[current=true]:text-sea-deep"
              >
                {label}
              </Link>
            </li>
          ))}
        </ul>
      </nav>

      <Form action="/admin/orders" role="search" className="mt-4 flex max-w-xl gap-2">
        {filter !== 'open' && <input type="hidden" name="status" value={filter} />}
        <label htmlFor="order-search" className="sr-only">
          Tìm theo mã đơn hoặc số điện thoại
        </label>
        <Input key={q} id="order-search" name="q" type="search" defaultValue={q} placeholder="Mã đơn hoặc số điện thoại" className="h-11 rounded-xl bg-surface text-base" />
        <Button type="submit" size="lg" className="h-11 px-5">
          Tìm
        </Button>
      </Form>

      <OrderRows list={list} />

      {(page > 1 || list.older) && (
        <nav aria-label="Trang" className="mt-6 flex flex-wrap gap-3">
          {page > 1 && (
            <Button asChild variant="outline" size="lg">
              <Link href={ordersAddress(filter, q, page - 1)}>Đơn mới hơn</Link>
            </Button>
          )}
          {list.older && (
            <Button asChild variant="outline" size="lg">
              <Link href={ordersAddress(filter, q, page + 1)}>Đơn cũ hơn</Link>
            </Button>
          )}
        </nav>
      )}
    </div>
  )
}
