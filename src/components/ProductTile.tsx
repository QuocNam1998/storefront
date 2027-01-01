import { Plus } from 'lucide-react'
import { useEffect, useRef } from 'react'
import Link from 'next/link'
import { DealBadge, OldPrice } from '@/components/DealMarks'
import { ProductImage } from '@/components/ProductImage'
import { QuantityStepper, StockLimitNote } from '@/components/QuantityStepper'
import { Button } from '@/components/ui/button'
import type { Product } from '@/data/catalog'
import { formatPrice, formatUnitPrice, STOCK_TEXT, stockLevel } from '@/lib/store'
import { useCart } from '@/store/cart-context'

/** Shows the product's first pack, and adds it straight from the tile. */
export function ProductTile({ product }: { product: Product }) {
  const { add, getQty, setQty } = useCart()
  const pack = product.packs[0]
  const qty = getQty(pack.id)
  const stock = stockLevel(pack.stock)
  const inStock = stock !== 'out'
  const showStepper = inStock && qty > 0
  const controlRef = useRef<HTMLDivElement>(null)
  const refocus = useRef(false)
  // Whether the shopper was on this tile's control, until they moved somewhere else on purpose.
  const wasOnControl = useRef(false)

  // Pressing Thêm, or taking the quantity to 0, swaps the button the shopper just pressed for another. So does a change
  // the server refused, which swaps it back (R16). Move focus to the new control, or a keyboard shopper is sent back to
  // the top of the page.
  useEffect(() => {
    const lost = wasOnControl.current && document.activeElement === document.body
    if (!refocus.current && !lost) return
    refocus.current = false
    controlRef.current?.querySelector<HTMLButtonElement>('button:not(:disabled)')?.focus()
  }, [showStepper])

  return (
    // Keeps the hidden "old price" label inside the tile, or a sideways row of tiles makes the whole page scroll on phones.
    <article className="relative flex min-w-0 flex-col rounded-2xl border border-line bg-surface p-3">
      <Link href={`/p/${product.slug}`} className="group block rounded-md">
        <div className="relative">
          <ProductImage product={product} />
          <DealBadge pack={pack} />
        </div>
        <h3 className="mt-3 line-clamp-2 font-semibold group-hover:underline">{product.name}</h3>
      </Link>
      <p className="mt-1 text-sm text-ink-soft">{pack.label}</p>
      <p className="mt-1 flex flex-wrap items-baseline gap-x-2">
        <span className="text-lg font-bold text-sea tabular-nums">{formatPrice(pack.price)}</span>
        <OldPrice pack={pack} />
      </p>
      <p className="text-sm text-ink-soft tabular-nums">{formatUnitPrice(pack)}</p>
      {STOCK_TEXT[stock] && <p className="mt-1 text-sm font-medium text-ink-soft">{STOCK_TEXT[stock]}</p>}
      <div
        ref={controlRef}
        onFocus={() => (wasOnControl.current = true)}
        onBlur={(e) => {
          // A button taken off the page leaves nothing focused. Moving to another control names where focus went.
          if (e.relatedTarget) wasOnControl.current = false
          // A 0 typed just before moving there must not pull focus back to this tile (type-quantity R6).
          if (e.relatedTarget && !e.currentTarget.contains(e.relatedTarget)) refocus.current = false
        }}
        className="mt-auto pt-3"
      >
        {showStepper ? (
          <QuantityStepper
            value={qty}
            min={0}
            max={pack.stock}
            onChange={(q) => {
              refocus.current = q === 0
              setQty(pack.id, q)
            }}
            label={`Số lượng ${product.name}`}
            filled
          />
        ) : (
          <Button
            variant="outline"
            className="h-10 w-full rounded-lg border-sea bg-surface font-semibold text-sea hover:bg-sea/10 hover:text-sea-deep"
            disabled={!inStock}
            onClick={() => {
              refocus.current = true
              add(product, pack, 1)
            }}
            aria-label={`Thêm ${product.name} vào giỏ`}
          >
            <Plus aria-hidden="true" />
            <span>
              Thêm<span className="hidden md:inline"> vào giỏ</span>
            </span>
          </Button>
        )}
        <StockLimitNote show={showStepper && qty >= pack.stock} className="mt-1.5" />
      </div>
    </article>
  )
}
