import { Minus, Plus } from 'lucide-react'
import { useState, type KeyboardEvent } from 'react'
import { STOCK_LIMIT_TEXT } from '@/lib/store'
import { cn } from '@/lib/utils'

interface Props {
  value: number
  onChange: (qty: number) => void
  min?: number
  /** The highest it can go: what the pack has left. */
  max: number
  label: string
  size?: 'sm' | 'lg'
  /** Full width and green, reading "N trong giỏ": the control a product tile turns into. */
  filled?: boolean
}

/** The number between − and +, which the shopper can type over (type-quantity). */
function QuantityField({ value, onChange, min, label, size, filled }: Required<Omit<Props, 'max'>>) {
  // What the shopper is typing, until they press Enter or leave the field. null when they aren't typing.
  const [draft, setDraft] = useState<string | null>(null)
  const text = draft ?? String(value)
  // A number above max goes to onChange as typed: the cart and the product page both lower it to what's in stock.
  const commit = () => {
    setDraft(null)
    const typed = Number(draft)
    if (draft && typed >= min && typed !== value) onChange(typed)
  }
  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key === 'Enter') commit()
    if (e.key === 'Escape') setDraft(null)
  }
  // A label, so pressing anywhere between the buttons enters the field. Phones show 16 px, or iPhones zoom in on it.
  return (
    <label className={cn('relative cursor-text text-center font-semibold whitespace-nowrap tabular-nums', size === 'sm' && 'text-base md:text-sm', filled && 'flex-1')}>
      {/* Screen readers don't announce a field's new value on their own. */}
      <span className="sr-only" aria-live="polite">
        {value}
      </span>
      <input
        type="text"
        inputMode="numeric"
        autoComplete="off"
        aria-label={label}
        value={text}
        onChange={(e) => /^\d*$/.test(e.target.value) && setDraft(e.target.value)}
        onFocus={(e) => e.currentTarget.select()}
        onClick={(e) => e.currentTarget.select()}
        onBlur={commit}
        onKeyDown={onKeyDown}
        style={{ width: `${Math.min(5, Math.max(1, text.length))}ch` }}
        className={cn(
          'box-content rounded-sm text-center',
          filled && '-mx-1 px-1 focus:bg-surface focus:text-sea focus-visible:-outline-offset-2',
          !filled && (size === 'lg' ? 'min-w-8' : 'min-w-6'),
        )}
      />
      {filled && <span className="hidden md:inline"> trong giỏ</span>}
    </label>
  )
}

export function QuantityStepper({ value, onChange, min = 1, max, label, size = 'sm', filled = false }: Props) {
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
      <QuantityField value={value} onChange={onChange} min={min} label={label} size={size} filled={filled} />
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
