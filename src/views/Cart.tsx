'use client'

import Link from 'next/link'
import { CartLineRow } from '@/components/CartLineRow'
import { FreeDeliveryProgress } from '@/components/FreeDeliveryProgress'
import { CartPageSkeleton } from '@/components/Skeletons'
import { Button } from '@/components/ui/button'
import { formatPrice } from '@/lib/store'
import { useCart } from '@/store/cart-context'

export function Cart() {
  const { loaded, lines, subtotal } = useCart()

  return (
    <div className="mx-auto max-w-7xl px-4 pt-8 sm:px-6">
      <h1 className="text-3xl font-semibold sm:text-4xl">Giỏ hàng</h1>

      {/* While the cart loads, a skeleton rather than a cart that may be wrong. */}
      {!loaded && lines.length === 0 && <CartPageSkeleton />}
      {loaded && lines.length === 0 && (
        <div className="mt-8 max-w-md">
          <p className="text-lg">Giỏ hàng đang trống.</p>
          <Button asChild size="xl" className="mt-4">
            <Link href="/">Tiếp tục mua sắm</Link>
          </Button>
        </div>
      )}
      {lines.length > 0 && (
        <div className="mt-8 grid items-start gap-8 lg:grid-cols-[1fr_22rem]">
          <ul className="divide-y divide-line rounded-2xl border border-line bg-surface px-4">
            {lines.map((line) => (
              <CartLineRow key={line.packId} line={line} />
            ))}
          </ul>
          <section aria-label="Tóm tắt" className="space-y-4 rounded-2xl border border-line bg-surface p-5">
            <div className="flex items-baseline justify-between">
              <span>Tạm tính</span>
              <span className="text-xl font-bold tabular-nums">{formatPrice(subtotal)}</span>
            </div>
            <FreeDeliveryProgress subtotal={subtotal} />
            <Button asChild size="xl" className="w-full">
              <Link href="/checkout">Thanh toán</Link>
            </Button>
          </section>
        </div>
      )}
    </div>
  )
}
