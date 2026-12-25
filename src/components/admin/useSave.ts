'use client'

import { useEffect, useState, useTransition, type RefObject } from 'react'
import { SAVE_FAILED, type Errors, type SaveResult } from '@/lib/admin-forms'

/**
 * Sends a form's save and keeps what the page says about it: Đã lưu., each field's problem with focus on the first,
 * or that it couldn't be saved, keeping what was typed. A save already on its way isn't sent again (R15, R16).
 */
export function useSave<F extends string>(form: RefObject<HTMLFormElement | null>) {
  const [pending, startSaving] = useTransition()
  const [errors, setErrors] = useState<Errors<F>>({})
  const [message, setMessage] = useState('')

  useEffect(() => {
    const first = Object.keys(errors)[0]
    if (first) form.current?.querySelector<HTMLElement>(`#${first}`)?.focus()
  }, [errors, form])

  const save = (send: () => Promise<SaveResult<F>>, saved?: (id: number) => void) => {
    if (pending) return
    setMessage('')
    startSaving(async () => {
      const answer = await send().catch(() => null)
      startSaving(() => {
        if (!answer) return setMessage(SAVE_FAILED)
        if ('errors' in answer) return setErrors(answer.errors)
        setErrors({})
        setMessage('Đã lưu.')
        saved?.(answer.id)
      })
    })
  }

  return { pending, errors, message, save }
}
