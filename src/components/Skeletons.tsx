'use client'

import { useEffect, useState, type ReactNode } from 'react'
import { GRID_CLASSES } from '@/components/ProductGrid'
import { WAIT_MS } from '@/components/WhenReady'
import { cn } from '@/lib/utils'

function Block({ className }: { className?: string }) {
  return <div className={cn('animate-pulse rounded-lg bg-line', className)} />
}

/** Says `Đang tải…` once to screen readers, and keeps the blocks themselves out of their reach and out of Tab's (R31). */
function Loading({ className, children }: { className?: string; children: ReactNode }) {
  return (
    <div aria-busy="true" className={className}>
      <p role="status" className="sr-only">
        Đang tải…
      </p>
      <div aria-hidden="true">{children}</div>
    </div>
  )
}

function TileSkeleton() {
  return (
    <li className="flex flex-col rounded-2xl border border-line bg-surface p-3">
      <Block className="aspect-square w-full rounded-xl" />
      <Block className="mt-3 h-5 w-4/5" />
      <Block className="mt-2 h-4 w-1/2" />
      <Block className="mt-2 h-6 w-2/3" />
      <Block className="mt-4 h-10 w-full" />
    </li>
  )
}

/** The home, category, deals and search pages: a heading and a grid of tiles in the same columns as the real ones. */
export function TileGridSkeleton() {
  return (
    <Loading>
      <Block className="h-8 w-48" />
      <ul className={GRID_CLASSES}>
        {Array.from({ length: 6 }, (_, i) => (
          <TileSkeleton key={i} />
        ))}
      </ul>
    </Loading>
  )
}

/** The product page: the image, then the name, price, pack choice and buttons beside it, or below it on a phone. */
export function ProductSkeleton() {
  return (
    <Loading className="mx-auto max-w-7xl px-4 pt-6 sm:px-6">
      <div className="grid grid-cols-1 md:grid-cols-2 md:gap-10">
        <Block className="aspect-square w-full rounded-xl" />
        <div className="max-md:mt-6">
          <Block className="h-7 w-24 rounded-full" />
          <Block className="mt-3 h-9 w-3/4" />
          <Block className="mt-3 h-8 w-40" />
          <div className="mt-6 grid grid-cols-2 gap-3">
            <Block className="h-16 rounded-xl" />
            <Block className="h-16 rounded-xl" />
          </div>
          <Block className="mt-6 h-12 rounded-xl" />
        </div>
      </div>
    </Loading>
  )
}

/** True once the cart has taken 300 ms to load, so a quicker load never flashes a skeleton (R31). */
function useSlow(): boolean {
  const [slow, setSlow] = useState(false)
  useEffect(() => {
    const timer = setTimeout(() => setSlow(true), WAIT_MS)
    return () => clearTimeout(timer)
  }, [])
  return slow
}

// The count, drawer, panel and bar stay quiet for screen readers, since the page around them has loaded. Only the cart
// page and checkout, whose content is the cart, say Đang tải…

/** The cart count's circle, keeping its place while the cart loads. */
export function CountSkeleton() {
  const slow = useSlow()
  return <span aria-hidden="true" className={cn('block size-6 rounded-full', slow ? 'animate-pulse bg-line' : 'invisible')} />
}

function LineSkeleton() {
  return (
    <li className="flex items-start gap-3 py-3">
      <Block className="size-12 shrink-0 rounded-xl" />
      <div className="flex-1 space-y-2">
        <Block className="h-4 w-3/4" />
        <Block className="h-4 w-1/3" />
      </div>
    </li>
  )
}

/** Cart lines in the drawer and the desktop cart panel while the cart loads. */
export function CartLinesSkeleton() {
  if (!useSlow()) return null
  return (
    <ul aria-hidden="true" className="mt-2 divide-y divide-line px-4 xl:px-0">
      {[0, 1].map((i) => (
        <LineSkeleton key={i} />
      ))}
    </ul>
  )
}

/** The phone cart bar while the cart loads. */
export function CartBarSkeleton() {
  if (!useSlow()) return null
  return <div aria-hidden="true" data-bottom-bar className="fixed inset-x-3 bottom-3 z-30 h-16 animate-pulse rounded-2xl bg-line md:hidden" />
}

/** The cart page and checkout while the cart loads: the lines, then the totals beside them. */
export function CartPageSkeleton() {
  if (!useSlow()) return null
  return (
    <Loading className="mt-8">
      <div className="grid items-start gap-8 lg:grid-cols-[1fr_22rem]">
        <ul className="divide-y divide-line rounded-2xl border border-line bg-surface px-4">
          {[0, 1, 2].map((i) => (
            <LineSkeleton key={i} />
          ))}
        </ul>
        <div className="space-y-4 rounded-2xl border border-line bg-surface p-5">
          <Block className="h-6 w-full" />
          <Block className="h-2 w-full" />
          <Block className="h-12 w-full rounded-xl" />
        </div>
      </div>
    </Loading>
  )
}

/** The order confirmation: its heading, then where it goes and what's in it, side by side from tablet width. */
export function OrderSkeleton() {
  return (
    <Loading className="mx-auto max-w-7xl px-4 pt-8 sm:px-6">
      <Block className="h-9 w-2/3" />
      <Block className="mt-3 h-6 w-1/2" />
      <div className="mt-8 grid items-start gap-8 md:grid-cols-[1fr_22rem]">
        <div className="space-y-2 rounded-2xl border border-line bg-surface p-5">
          <Block className="h-5 w-24" />
          <Block className="h-4 w-1/2" />
          <Block className="h-4 w-1/3" />
          <Block className="h-4 w-3/4" />
        </div>
        <ul className="divide-y divide-line rounded-2xl border border-line bg-surface px-5">
          {[0, 1].map((i) => (
            <LineSkeleton key={i} />
          ))}
        </ul>
      </div>
    </Loading>
  )
}

/** An admin list (orders, products): its heading, filters and search, then rows of two lines each. */
export function AdminListSkeleton() {
  return (
    <Loading className="mx-auto max-w-7xl px-4 pt-8 sm:px-6">
      <Block className="h-9 w-40" />
      <Block className="mt-6 h-9 w-full max-w-xl" />
      <Block className="mt-4 h-11 w-full max-w-xl rounded-xl" />
      <ul className="mt-6 divide-y divide-line rounded-2xl border border-line bg-surface px-4">
        {[0, 1, 2, 3, 4].map((i) => (
          <li key={i} className="space-y-2 py-4">
            <Block className="h-5 w-1/2" />
            <Block className="h-4 w-3/4" />
          </li>
        ))}
      </ul>
    </Loading>
  )
}

/** An admin form (product, pack, category): the link back, the heading, then labelled fields in a card. */
export function AdminFormSkeleton() {
  return (
    <Loading className="mx-auto max-w-7xl px-4 pt-6 sm:px-6">
      <Block className="h-5 w-24" />
      <Block className="mt-4 h-9 w-64 max-w-full" />
      <div className="mt-6 max-w-2xl space-y-5 rounded-2xl border border-line bg-surface p-5">
        {[0, 1, 2, 3].map((i) => (
          <div key={i}>
            <Block className="h-4 w-28" />
            <Block className="mt-2 h-11 w-full" />
          </div>
        ))}
      </div>
    </Loading>
  )
}
