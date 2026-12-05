import { Minus, Plus } from 'lucide-react'
import { MAX_QTY, STOCK_LIMIT_TEXT } from '@/lib/store'
import { cn } from '@/lib/utils'

interface Props {
  value: number
  onChange: (qty: number) => void
  min?: number
  /** The highest it can go: 99, or less when the pack has less left (R6). */
  max?: number
  label: string
  size?: 'sm' | 'lg'
  /** Full width and green, reading "N trong giỏ": the control a product tile turns into. */
  filled?: boolean
}

export function QuantityStepper({ value, onChange, min = 1, max = MAX_QTY, label, size = 'sm', filled = false }: Props) {
  // Hover fades the button rather than filling it: the buttons reach over the stepper's border, so a fill would hide it.
  const btn = cn(
    'grid place-items-center transition-opacity hover:opacity-70 aria-disabled:cursor-default aria-disabled:opacity-40 aria-disabled:hover:opacity-40',
    filled ? 'size-10 text-surface' : 'text-ink',
    !filled && (size === 'lg' ? 'size-12' : 'size-8'),
  )
  const canLess = value > min
  const canMore = value < max
  // Unavailable buttons stay focusable, so reaching a limit never drops the keyboard shopper's place (R18).
  return (
    <div
      role="group"
      aria-label={label}
      className={cn(
        'inline-flex items-center rounded-lg border',
        filled ? 'h-10 w-full justify-between border-sea bg-sea text-surface' : 'border-input bg-surface',
        !filled && (size === 'lg' ? 'h-12' : 'h-8'),
      )}
    >
      <button type="button" className={btn} onClick={() => canLess && onChange(value - 1)} aria-disabled={!canLess} aria-label="Giảm số lượng">
        <Minus className="size-4" />
      </button>
      <span className={cn('text-center font-semibold tabular-nums', size === 'lg' ? 'w-8' : 'min-w-6 text-sm')} aria-live="polite">
        {value}
        {filled && <span className="hidden md:inline"> trong giỏ</span>}
      </span>
      <button type="button" className={btn} onClick={() => canMore && onChange(value + 1)} aria-disabled={!canMore} aria-label="Tăng số lượng">
        <Plus className="size-4" />
      </button>
    </div>
  )
}

/** Says the cart holds everything left of a pack. Always on the page, so screen readers hear it when it appears (R6, R18). */
export function StockLimitNote({ show, className }: { show: boolean; className?: string }) {
  return (
    <p aria-live="polite" className={cn('text-sm font-medium text-ink-soft', show && className)}>
      {show && STOCK_LIMIT_TEXT}
    </p>
  )
}
