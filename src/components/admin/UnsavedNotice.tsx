'use client'

import { useEffect, useRef, useState } from 'react'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog'

/** What leaves the page: a link, though not one to a place on this page, and any control marked data-leaves. */
const LEAVES = 'a[href]:not([href^="#"]), [data-leaves]'

/**
 * While a form has unsaved changes, asks before anything pressed on the page leaves it, and has the browser ask before
 * a reload or closing the tab (unsaved-product-notice R3 to R6). Going ahead presses the same control again.
 */
export function UnsavedNotice({ unsaved }: { unsaved: boolean }) {
  const pressed = useRef<HTMLElement>(null)
  const leaving = useRef(false)
  const [open, setOpen] = useState(false)

  useEffect(() => {
    if (!unsaved) return
    const askFirst = (e: MouseEvent) => {
      const control = e.target instanceof Element ? e.target.closest<HTMLElement>(LEAVES) : null
      // With one of these keys, the link opens in a new tab or window and the form stays.
      if (!control || leaving.current || e.ctrlKey || e.metaKey || e.shiftKey) return
      e.preventDefault()
      e.stopPropagation()
      pressed.current = control
      setOpen(true)
    }
    const browserAsks = (e: BeforeUnloadEvent) => {
      if (!leaving.current) e.preventDefault()
    }
    // On the way down from the window, so this runs before the link's own handler.
    window.addEventListener('click', askFirst, true)
    window.addEventListener('beforeunload', browserAsks)
    return () => {
      window.removeEventListener('click', askFirst, true)
      window.removeEventListener('beforeunload', browserAsks)
    }
  }, [unsaved])

  const leave = () => {
    leaving.current = true
    pressed.current?.click()
  }

  return (
    <AlertDialog open={open} onOpenChange={setOpen}>
      <AlertDialogContent
        onCloseAutoFocus={(e) => {
          e.preventDefault()
          pressed.current?.focus()
        }}
      >
        <AlertDialogHeader>
          <AlertDialogTitle className="text-lg font-semibold">Bạn chưa lưu thay đổi</AlertDialogTitle>
          <AlertDialogDescription className="text-base text-ink-soft">Nếu rời trang này, các thay đổi của sản phẩm sẽ mất.</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel size="lg">Ở lại</AlertDialogCancel>
          <AlertDialogAction size="lg" onClick={leave}>
            Rời đi
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}
