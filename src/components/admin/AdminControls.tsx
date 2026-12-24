'use client'

import { useRef } from 'react'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '@/components/ui/alert-dialog'
import { Button } from '@/components/ui/button'

interface ConfirmProps {
  /** The button's text, and the confirming button's in the dialog. */
  label: string
  /** What screen readers hear after the label, when several rows each have this button. */
  name?: string
  /** The text of the dialog's button that changes nothing, such as Không or Hủy. */
  cancel: string
  /** The question the dialog asks, such as Hủy đơn THY-100001? */
  question: string
  /** What happens if Thy goes ahead. */
  detail: string
  onConfirm: () => void
  disabled?: boolean
}

/**
 * A button that asks first. The dialog takes focus, and closing it with Esc or its cancel button hands focus back to
 * the button (R23, R28, R35). Going ahead leaves focus to the page, since the change may take the button away.
 */
export function ConfirmButton({ label, name, cancel, question, detail, onConfirm, disabled }: ConfirmProps) {
  const confirmed = useRef(false)
  return (
    <AlertDialog>
      <AlertDialogTrigger asChild>
        <Button
          type="button"
          size="lg"
          variant="outline"
          aria-disabled={disabled}
          // While the last change is still being saved, the dialog stays shut.
          onClick={(e) => disabled && e.preventDefault()}
          className="aria-disabled:opacity-60"
        >
          {label}
          {name && <span className="sr-only"> {name}</span>}
        </Button>
      </AlertDialogTrigger>
      <AlertDialogContent
        onCloseAutoFocus={(e) => {
          if (confirmed.current) e.preventDefault()
          confirmed.current = false
        }}
      >
        <AlertDialogHeader>
          <AlertDialogTitle className="text-lg font-semibold">{question}</AlertDialogTitle>
          <AlertDialogDescription className="text-base text-ink-soft">{detail}</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel size="lg">{cancel}</AlertDialogCancel>
          <AlertDialogAction
            size="lg"
            onClick={() => {
              confirmed.current = true
              onConfirm()
            }}
          >
            {label}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}

interface MoveProps {
  /** The row's name, which screen readers hear after Lên or Xuống. */
  name: string
  id: number
  /** Every row's id, in the order the page shows them. */
  ids: number[]
  onOrder: (ids: number[]) => void
}

/**
 * Lên and Xuống for one row of a list Thy puts in order, without dragging (R12, R35). At either end of the list the
 * button can still be reached but does nothing, so focus stays on it when its row arrives there.
 */
export function MoveButtons({ name, id, ids, onOrder }: MoveProps) {
  const at = ids.indexOf(id)
  const move = (to: number) => {
    if (to < 0 || to >= ids.length) return
    const order = [...ids]
    ;[order[at], order[to]] = [order[to], order[at]]
    onOrder(order)
  }
  return (
    <div className="flex shrink-0 gap-2">
      {[
        { label: 'Lên', to: at - 1 },
        { label: 'Xuống', to: at + 1 },
      ].map(({ label, to }) => (
        <Button
          key={label}
          type="button"
          variant="outline"
          size="lg"
          aria-disabled={to < 0 || to >= ids.length}
          onClick={() => move(to)}
          className="aria-disabled:opacity-60"
        >
          {label}
          <span className="sr-only"> {name}</span>
        </Button>
      ))}
    </div>
  )
}

/** A form's save button, which reads Đang lưu… while the save is on its way, and what became of the last save. */
export function SaveRow({ pending, message }: { pending: boolean; message: string }) {
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
      {/* Stays focusable while saving, so a second press does nothing and focus stays put (R16). */}
      <Button type="submit" size="xl" aria-disabled={pending} className="aria-disabled:opacity-60">
        {pending ? 'Đang lưu…' : 'Lưu'}
      </Button>
      <p role="status" className="font-medium text-sea-deep">
        {message}
      </p>
    </div>
  )
}
