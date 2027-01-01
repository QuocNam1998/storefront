'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { Suspense, use, useState, useTransition, type ReactNode } from 'react'
import { Button } from '@/components/ui/button'
import { changeStoreOpen, signOut } from '@/lib/admin-actions'
import { cn } from '@/lib/utils'

const LINKS = [
  { href: '/admin/orders', label: 'Đơn hàng' },
  { href: '/admin/products', label: 'Sản phẩm' },
  { href: '/admin/categories', label: 'Danh mục' },
]

/** Whether a link leads to the section this page is in. /admin is the orders list (R1). */
function isCurrent(href: string, pathname: string): boolean {
  return pathname === href || pathname.startsWith(`${href}/`) || (href === '/admin/orders' && pathname === '/admin')
}

/**
 * Whether the store is open, with the one control that closes or reopens it. While it's closed this is the banner at
 * the top of every admin page (R37). Shows nothing if the state couldn't be read.
 */
function StoreSwitch({ storeOpen }: { storeOpen: Promise<boolean | null> }) {
  const read = use(storeOpen)
  const [open, setOpen] = useState(read)
  const [shownRead, setShownRead] = useState(read)
  const [pending, startChanging] = useTransition()

  // A fresh read from the server, after moving between pages, replaces what this page last showed.
  if (shownRead !== read) {
    setShownRead(read)
    setOpen(read)
  }
  if (open === null) return null

  const change = () => {
    if (pending) return
    startChanging(async () => {
      // Asks for the state the button names, and shows the state the server answers with (R42).
      const now = await changeStoreOpen(!open)
      startChanging(() => setOpen(now))
    })
  }

  return (
    <div className={cn('border-b', open ? 'border-line bg-surface' : 'border-ink bg-ink text-surface')}>
      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-x-4 gap-y-2 px-4 py-2 sm:px-6">
        <p role="status" className="font-medium">
          {open ? 'Cửa hàng đang mở.' : 'Cửa hàng đang đóng. Khách xem được nhưng chưa đặt hàng được.'}
        </p>
        <Button
          type="button"
          size="lg"
          variant={open ? 'outline' : 'secondary'}
          aria-disabled={pending}
          onClick={change}
          className={cn('aria-disabled:opacity-60', !open && 'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-surface focus-visible:outline-solid')}
        >
          {open ? 'Đóng cửa hàng để cập nhật' : 'Mở lại cửa hàng'}
        </Button>
      </div>
    </div>
  )
}

/** The frame around every admin page but sign-in: the store's state, the sections and Đăng xuất (R3, R37). */
export function AdminChrome({ storeOpen, children }: { storeOpen: Promise<boolean | null>; children: ReactNode }) {
  const pathname = usePathname()
  return (
    <div className="flex min-h-svh flex-col">
      <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:top-2 focus:left-2 focus:z-50 focus:rounded-md focus:bg-ink focus:px-4 focus:py-2 focus:text-surface">
        Bỏ qua đến nội dung chính
      </a>
      <Suspense>
        <StoreSwitch storeOpen={storeOpen} />
      </Suspense>
      <header className="border-b border-line bg-surface">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-x-6 gap-y-2 px-4 py-3 sm:px-6">
          {/* Opens the store, so Thy can see her changes there (unsaved-product-notice R1). */}
          <Link href="/" className="mr-auto rounded-sm text-lg font-bold text-sea hover:underline md:mr-0">
            Quản lý cửa hàng
          </Link>
          <nav aria-label="Quản lý" className="order-last w-full md:order-none md:mr-auto md:w-auto">
            <ul className="flex gap-1">
              {LINKS.map((link) => (
                <li key={link.href}>
                  <Link
                    href={link.href}
                    aria-current={isCurrent(link.href, pathname) ? 'page' : undefined}
                    className="block rounded-lg px-3 py-2 font-semibold text-ink-soft hover:bg-mist hover:text-ink aria-[current=page]:bg-sea/10 aria-[current=page]:text-sea"
                  >
                    {link.label}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
          <form action={signOut}>
            <Button type="submit" variant="outline" size="lg" data-leaves>
              Đăng xuất
            </Button>
          </form>
        </div>
      </header>
      <main id="main" className="flex-1 pb-16">
        {children}
      </main>
    </div>
  )
}
