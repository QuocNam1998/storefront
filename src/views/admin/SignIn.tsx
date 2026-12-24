'use client'

import { useRef, useState, useTransition, type FormEvent } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { signIn } from '@/lib/admin-actions'

export function SignIn({ next }: { next: string }) {
  const [password, setPassword] = useState('')
  const [wrong, setWrong] = useState(false)
  const [pending, startSigningIn] = useTransition()
  const field = useRef<HTMLInputElement>(null)

  const submit = (e: FormEvent) => {
    e.preventDefault()
    if (pending) return
    startSigningIn(async () => {
      // The right password moves on to the page that was asked for.
      if ((await signIn(password, next)) !== 'wrong') return
      startSigningIn(() => {
        setWrong(true)
        setPassword('')
        field.current?.focus()
      })
    })
  }

  return (
    <main id="main" className="grid min-h-svh place-items-center px-4 py-12">
      <div className="w-full max-w-sm rounded-2xl border border-line bg-surface p-6">
        <h1 className="text-2xl font-semibold">Đăng nhập quản lý</h1>
        <form onSubmit={submit} noValidate className="mt-6">
          <Label htmlFor="password">Mật khẩu</Label>
          <Input
            ref={field}
            id="password"
            name="password"
            type="password"
            autoComplete="current-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            aria-invalid={wrong ? true : undefined}
            aria-describedby="password-error"
            className="mt-1.5 h-11 bg-surface text-base"
          />
          {/* Always there, so screen readers announce the message as it appears (R35). */}
          <p id="password-error" role="status" className="mt-1.5 min-h-5 text-sm font-medium text-sea-deep">
            {wrong && 'Sai mật khẩu.'}
          </p>
          <Button type="submit" size="xl" aria-disabled={pending} className="mt-4 w-full aria-disabled:opacity-60">
            {pending ? 'Đang đăng nhập…' : 'Đăng nhập'}
          </Button>
        </form>
      </div>
    </main>
  )
}
