import Link from 'next/link'
import { ProductImage } from '@/components/ProductImage'
import { QuantityStepper, StockLimitNote } from '@/components/QuantityStepper'
import { formatPrice, lineLimit } from '@/lib/store'
import type { CartLine } from '@/lib/carts'
import { useCart } from '@/store/cart-context'

export function CartLineRow({ line, onNavigate }: { line: CartLine; onNavigate?: () => void }) {
  const { setQty, remove } = useCart()

  return (
    <li className="flex items-start gap-3 py-3">
      <div className="w-12 shrink-0">
        <ProductImage product={line.product} />
      </div>
      <div className="min-w-0 flex-1">
        <Link href={`/p/${line.product.slug}`} onClick={onNavigate} className="leading-snug font-semibold hover:underline">
          {line.product.name}
        </Link>
        <p className="text-sm text-muted-foreground">{line.pack.label}</p>
        <p className="font-semibold text-sea tabular-nums">{formatPrice(line.lineTotal)}</p>
        <StockLimitNote show={line.qty >= line.pack.stock} className="mt-1" />
      </div>
      <div className="flex flex-col items-end gap-1.5">
        <QuantityStepper
          value={line.qty}
          max={lineLimit(line.pack.stock)}
          onChange={(q) => setQty(line.packId, q)}
          label={`Số lượng ${line.product.name}`}
        />
        <button
          type="button"
          className="rounded-md text-sm text-muted-foreground underline underline-offset-4 hover:text-ink"
          onClick={() => remove(line.packId)}
          aria-label={`Xoá ${line.product.name}, ${line.pack.label}`}
        >
          Xoá
        </button>
      </div>
    </li>
  )
}
