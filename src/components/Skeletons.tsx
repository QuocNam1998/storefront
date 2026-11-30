import type { ReactNode } from 'react'
import { cn } from '@/lib/utils'

// Kept here rather than in the product grid, which runs in the browser, so the server can render the skeleton.
export const GRID_CLASSES = 'mt-4 grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-3'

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
