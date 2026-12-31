'use client'

import { ArrowRight, LayoutGrid } from 'lucide-react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { Suspense, use, type ReactNode } from 'react'
import { CartLineRow } from '@/components/CartLineRow'
import { FreeDeliveryProgress } from '@/components/FreeDeliveryProgress'
import { OrderTotals } from '@/components/OrderTotals'
import { CartBarSkeleton, CartLinesSkeleton } from '@/components/Skeletons'
import { CartCount } from '@/components/SiteChrome'
import { Button } from '@/components/ui/button'
import { navLinks, type Catalog } from '@/data/catalog'
import { deliveryFee, formatPrice } from '@/lib/store'
import { cn } from '@/lib/utils'
import { useCart } from '@/store/cart-context'

function SidebarLinks({ catalog }: { catalog: Promise<Catalog | null> }) {
  const pathname = usePathname()
  const loaded = use(catalog)
  if (!loaded) return null
  const links = [
    { to: '/', label: 'Tất cả', icon: LayoutGrid, tint: 'border border-line bg-surface', iconColor: 'text-sea', count: loaded.products.length },
    ...navLinks(loaded),
  ]
  return (
    <ul className="mt-3 space-y-1">
      {links.map((link) => (
        <li key={link.to}>
          <Link
            href={link.to}
            aria-current={pathname === link.to ? 'page' : undefined}
            className="flex items-center gap-3 rounded-xl border-2 border-transparent p-2 font-semibold hover:bg-surface aria-[current=page]:border-sea aria-[current=page]:bg-surface"
          >
            <span className={cn('grid size-9 shrink-0 place-items-center rounded-lg', link.tint)}>
              <link.icon aria-hidden="true" className={cn('size-5', link.iconColor)} strokeWidth={1.75} />
            </span>
            <span className="flex-1">{link.label}</span>
            <span className="text-sm text-ink-soft tabular-nums">{link.count}</span>
          </Link>
        </li>
      ))}
    </ul>
  )
}

/** It has no links if the catalog can't be read. */
function CategorySidebar({ catalog }: { catalog: Promise<Catalog | null> }) {
  return (
    <nav aria-label="Danh mục" className="sticky top-24 hidden xl:block">
      <p className="px-2 text-sm font-semibold text-ink-soft">Danh mục</p>
      <Suspense>
        <SidebarLinks catalog={catalog} />
      </Suspense>
    </nav>
  )
}

function CartPanel() {
  const { loaded, lines, count, subtotal } = useCart()
  const delivery = deliveryFee(subtotal)
  return (
    <aside
      aria-label="Giỏ hàng"
      className="sticky top-24 hidden max-h-[calc(100svh-7rem)] overflow-y-auto rounded-2xl border border-line bg-surface p-5 xl:block"
    >
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="text-xl font-semibold">Giỏ hàng</h2>
        {loaded && <span className="text-sm text-ink-soft">{count} món</span>}
      </div>
      {/* While the cart loads, its heading and a skeleton rather than a cart that may be wrong. */}
      {!loaded && lines.length === 0 && <CartLinesSkeleton />}
      {loaded && lines.length === 0 && <p className="mt-4 text-ink-soft">Giỏ hàng đang trống.</p>}
      {lines.length > 0 && (
        <>
          <ul className="mt-2 divide-y divide-line">
            {lines.map((line) => (
              <CartLineRow key={line.packId} line={line} />
            ))}
          </ul>
          <div className="mt-4">
            <FreeDeliveryProgress subtotal={subtotal} />
          </div>
          <OrderTotals subtotal={subtotal} delivery={delivery} />
          <Button asChild size="xl" className="mt-5 w-full">
            <Link href="/checkout">Thanh toán · {formatPrice(subtotal + delivery)}</Link>
          </Button>
        </>
      )}
    </aside>
  )
}

/** On phones, once the cart has items: a bar fixed to the bottom of the screen that opens the cart page. */
function CartBar() {
  const { loaded, count, subtotal } = useCart()
  if (!loaded) return <CartBarSkeleton />
  if (count === 0) return null
  return (
    <Link
      href="/cart"
      data-bottom-bar
      aria-label={`Xem giỏ hàng, ${count} món, ${formatPrice(subtotal)}`}
      className="fixed inset-x-3 bottom-3 z-30 flex items-center gap-3 rounded-2xl bg-ink p-3 pl-4 text-surface md:hidden"
    >
      <CartCount count={count} />
      <span className="flex-1">
        <span className="block text-sm">Giỏ hàng</span>
        <span className="block font-bold tabular-nums">{formatPrice(subtotal)}</span>
      </span>
      <span className="flex items-center gap-1.5 font-semibold">
        Xem giỏ
        <ArrowRight aria-hidden="true" className="size-4" />
      </span>
    </Link>
  )
}

/** The frame around the home, category, deals and search pages: sidebar, page, cart panel, and the phone cart bar. */
export function ShopLayout({ catalog, children }: { catalog: Promise<Catalog | null>; children: ReactNode }) {
  return (
    <div className="mx-auto grid max-w-7xl items-start gap-6 px-4 pt-6 sm:px-6 xl:grid-cols-[13rem_minmax(0,1fr)_20rem]">
      <CategorySidebar catalog={catalog} />
      <div className="min-w-0">{children}</div>
      <CartPanel />
      <CartBar />
    </div>
  )
}
