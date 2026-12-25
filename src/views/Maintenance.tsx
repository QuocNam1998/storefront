'use client'

import { useEffect, useRef, type ReactNode } from 'react'
import { StoreLogo } from '@/components/SiteChrome'
import { Button } from '@/components/ui/button'
import { useCart } from '@/store/cart-context'

/**
 * Takes the place of the whole page once the closed store refuses a change or an order. It has no links into the store,
 * and Tải lại loads the address the shopper was on (implement-admin-feature R40).
 */
export function Maintenance({ from }: { from: string }) {
  const heading = useRef<HTMLHeadingElement>(null)

  // The page under the shopper has gone, so screen readers start again from the new heading.
  useEffect(() => heading.current?.focus(), [])

  return (
    <main id="main" className="grid min-h-svh place-items-center px-4 py-12">
      <div className="flex max-w-md flex-col items-center text-center">
        <StoreLogo />
        <h1 ref={heading} tabIndex={-1} className="mt-10 rounded-md text-3xl font-semibold sm:text-4xl">
          Cửa hàng đang cập nhật
        </h1>
        <p className="mt-3 text-lg text-ink-soft">Vui lòng quay lại sau ít phút.</p>
        <Button size="xl" className="mt-8" onClick={() => window.location.assign(from)}>
          Tải lại
        </Button>
      </div>
    </main>
  )
}

/** Shows the store, or the maintenance page in place of all of it once the closed store has refused a write. */
export function ClosedGate({ children }: { children: ReactNode }) {
  const { closedAt } = useCart()
  return closedAt === null ? children : <Maintenance from={closedAt} />
}
