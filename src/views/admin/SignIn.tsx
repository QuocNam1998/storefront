'use client'

import { useRef, useState, useTransition, type FormEvent } from 'react'
import { Eye, EyeOff } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { signIn } from '@/lib/admin-actions'

const MESSAGE = {
  wrong: 'Sai mật khẩu.',
  blocked: 'Bạn đã nhập sai quá nhiều lần. Vui lòng thử lại sau 10 phút.',
}

export function SignIn({ next }: { next: string }) {
  const [password, setPassword] = useState('')
  const [shown, setShown] = useState(false)
  const [refused, setRefused] = useState<keyof typeof MESSAGE>()
  const [pending, startSigningIn] = useTransition()
  const field = useRef<HTMLInputElement>(null)

  const submit = (e: FormEvent) => {
    e.preventDefault()
    if (pending) return
    startSigningIn(async () => {
      // The right password moves on to the page that was asked for.
      const answer = await signIn(password, next)
      if (!answer) return
      startSigningIn(() => {
        setRefused(answer)
        // A blocked try's password was never checked, so it stays to be tried again (limit-sign-in-guesses R4).
        if (answer === 'wrong') setPassword('')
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
          <div className="relative mt-1.5">
            <Input
              ref={field}
              id="password"
              name="password"
              type={shown ? 'text' : 'password'}
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              aria-invalid={refused === 'wrong' ? true : undefined}
              aria-describedby="password-error"
              className="h-11 bg-surface pr-12 text-base"
            />
            <button
              type="button"
              onClick={() => setShown(!shown)}
              aria-label="Hiện mật khẩu"
              aria-pressed={shown}
              className="absolute inset-y-0 right-0 grid w-11 place-items-center rounded-lg text-ink-soft hover:text-ink"
            >
              {shown ? <Eye className="size-5" /> : <EyeOff className="size-5" />}
            </button>
          </div>
          {/* Always there, so screen readers announce the message as it appears (R35). */}
          <p id="password-error" role="status" className="mt-1.5 min-h-5 text-sm font-medium text-sea-deep">
            {refused && MESSAGE[refused]}
          </p>
          <Button type="submit" size="xl" aria-disabled={pending} className="mt-4 w-full aria-disabled:opacity-60">
            {pending ? 'Đang đăng nhập…' : 'Đăng nhập'}
          </Button>
        </form>
      </div>
    </main>
  )
}
