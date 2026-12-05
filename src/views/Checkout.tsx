'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useEffect, useRef, useState, useTransition, type FormEvent } from 'react'
import { OrderTotals } from '@/components/OrderTotals'
import { CartPageSkeleton } from '@/components/Skeletons'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Textarea } from '@/components/ui/textarea'
import { placeOrder } from '@/lib/actions'
import { EMPTY, OTHER, problemText, PROVINCES, validate, type Errors, type Form } from '@/lib/checkout'
import { DELIVERY_PROMISE, deliveryFee, formatPrice } from '@/lib/store'
import { useCart } from '@/store/cart'

export function Checkout() {
  const { loaded, lines, subtotal, replace } = useCart()
  const router = useRouter()
  const [form, setForm] = useState<Form>(EMPTY)
  const [errors, setErrors] = useState<Errors>({})
  const [submitted, setSubmitted] = useState(false)
  // Lines that stopped the order (R7, R25, R29), and whether placing it failed for any other reason (R17).
  const [problems, setProblems] = useState<string[]>([])
  const [failed, setFailed] = useState(false)
  const [placing, startPlacing] = useTransition()
  const formRef = useRef<HTMLFormElement>(null)
  const firstProblem = useRef<HTMLLIElement>(null)

  // Like a form error, a line that stopped the order takes focus, so the shopper hears and sees it first (R18).
  useEffect(() => {
    if (problems.length > 0) firstProblem.current?.focus()
  }, [problems])

  if (lines.length === 0) {
    return (
      <div className="mx-auto max-w-7xl px-4 pt-8 sm:px-6">
        <h1 className="text-3xl font-semibold sm:text-4xl">Thanh toán</h1>
        {/* While the cart loads, a skeleton rather than saying the cart is empty. */}
        {!loaded && <CartPageSkeleton />}
        {loaded && (
          <>
            <p className="mt-6 text-lg">Giỏ hàng đang trống, nên chưa có gì để thanh toán.</p>
            <Button asChild size="xl" className="mt-4">
              <Link href="/">Tiếp tục mua sắm</Link>
            </Button>
          </>
        )}
      </div>
    )
  }

  const delivery = deliveryFee(subtotal)

  const set = (key: keyof Form) => (value: string) => {
    const next = { ...form, [key]: value }
    setForm(next)
    if (submitted) setErrors(validate(next))
  }

  const onSubmit = (e: FormEvent) => {
    e.preventDefault()
    setSubmitted(true)
    const found = validate(form)
    setErrors(found)
    const first = Object.keys(found)[0]
    if (first) {
      formRef.current?.querySelector<HTMLElement>(`#${first}`)?.focus()
      return
    }
    if (placing) return
    setProblems([])
    setFailed(false)
    const shown = lines.map((l) => ({ packId: l.packId, price: l.pack.price }))
    startPlacing(async () => {
      try {
        const result = await placeOrder(form, shown)
        startPlacing(() => {
          if ('code' in result) {
            router.replace(`/order/${result.code}`)
            replace([])
            return
          }
          replace(result.lines)
          setProblems(result.problems.map(problemText))
        })
      } catch {
        setFailed(true)
      }
    })
  }

  const errorCount = Object.keys(errors).length

  return (
    <div className="mx-auto max-w-7xl px-4 pt-8 sm:px-6">
      <h1 className="text-3xl font-semibold sm:text-4xl">Thanh toán</h1>

      <div className="mt-8 grid gap-10 md:grid-cols-[1fr_22rem]">
        <form ref={formRef} onSubmit={onSubmit} noValidate className="space-y-10">
          {problems.length > 0 && (
            <div role="alert" className="rounded-lg border-2 border-sea-deep bg-surface p-4">
              <ul className="space-y-1">
                {problems.map((text, i) => (
                  <li key={text} ref={i === 0 ? firstProblem : undefined} tabIndex={-1} className="rounded-sm font-medium text-sea-deep">
                    {text}
                  </li>
                ))}
              </ul>
            </div>
          )}
          {submitted && errorCount > 0 && (
            <div role="alert" className="rounded-lg border-2 border-sea-deep bg-surface p-4">
              <p className="font-semibold text-sea-deep">{errorCount} trường cần được sửa trước khi đặt hàng.</p>
            </div>
          )}

          <fieldset className="space-y-4">
            <legend className="mb-4 text-xl font-semibold">Người nhận</legend>
            <Field id="name" label="Họ và tên" autoComplete="name" value={form.name} onChange={set('name')} error={errors.name} />
            <Field id="phone" label="Số điện thoại" type="tel" autoComplete="tel" value={form.phone} onChange={set('phone')} error={errors.phone} />
            <Field id="email" label="Email (không bắt buộc)" type="email" autoComplete="email" value={form.email} onChange={set('email')} error={errors.email} />
          </fieldset>

          <fieldset className="space-y-4">
            <legend className="mb-4 text-xl font-semibold">Địa chỉ giao hàng</legend>
            <Field id="street" label="Số nhà, tên đường" autoComplete="address-line1" value={form.street} onChange={set('street')} error={errors.street} />
            <Field id="ward" label="Phường/Xã" value={form.ward} onChange={set('ward')} error={errors.ward} />
            <div>
              <Label htmlFor="province">Tỉnh/Thành phố</Label>
              <Select value={form.province} onValueChange={set('province')}>
                <SelectTrigger
                  id="province"
                  aria-invalid={errors.province ? true : undefined}
                  aria-describedby={errors.province ? 'province-error' : undefined}
                  className="mt-1.5 w-full bg-surface text-base data-[size=default]:h-11"
                >
                  <SelectValue placeholder="Chọn tỉnh/thành phố" />
                </SelectTrigger>
                <SelectContent>
                  {PROVINCES.map((p) => (
                    <SelectItem key={p} value={p}>
                      {p}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {errors.province && <ErrorText id="province-error">{errors.province}</ErrorText>}
            </div>
            {form.province === OTHER && (
              <Field id="otherProvince" label="Tên tỉnh/thành phố" value={form.otherProvince} onChange={set('otherProvince')} error={errors.otherProvince} />
            )}
            <div>
              <Label htmlFor="note">Ghi chú cho người giao hàng (không bắt buộc)</Label>
              <Textarea id="note" value={form.note} onChange={(e) => set('note')(e.target.value)} className="mt-1.5 bg-surface text-base" />
            </div>
          </fieldset>

          <fieldset>
            <legend className="mb-4 text-xl font-semibold">Giao hàng</legend>
            <p className="rounded-2xl border border-line bg-surface p-4 font-medium">{DELIVERY_PROMISE} sau khi đặt hàng.</p>
          </fieldset>

          <fieldset>
            <legend className="mb-4 text-xl font-semibold">Thanh toán</legend>
            <div className="space-y-2 rounded-2xl border border-line bg-surface p-4">
              <p className="font-medium">Thanh toán khi nhận hàng (COD)</p>
              <p className="text-sm text-ink-soft">
                Đây là cửa hàng demo: không có thanh toán thật và đơn hàng sẽ không được giao.
              </p>
            </div>
          </fieldset>

          {failed && (
            <p role="alert" className="font-medium text-sea-deep">
              Chưa đặt được đơn hàng. Vui lòng thử lại.
            </p>
          )}
          {/* Stays focusable while the order is placed, so pressing it again does nothing and focus stays put (R17). */}
          <Button type="submit" size="xl" aria-disabled={placing} className="w-full aria-disabled:opacity-60 sm:w-auto sm:min-w-72">
            {placing ? 'Đang đặt hàng…' : 'Đặt hàng'}
          </Button>
        </form>

        <aside className="self-start rounded-2xl border border-line bg-surface p-6 md:sticky md:top-32" aria-label="Tóm tắt đơn hàng">
          <h2 className="font-semibold">Tóm tắt đơn hàng</h2>
          <ul className="mt-4 space-y-3">
            {lines.map((l) => (
              <li key={l.packId} className="flex justify-between gap-4 text-sm">
                <span>
                  <span className="font-medium">
                    {l.qty} × {l.product.name}
                  </span>
                  <span className="block text-ink-soft">{l.pack.label}</span>
                </span>
                <span className="tabular-nums">{formatPrice(l.lineTotal)}</span>
              </li>
            ))}
          </ul>
          <OrderTotals subtotal={subtotal} delivery={delivery} />
        </aside>
      </div>
    </div>
  )
}

function ErrorText({ id, children }: { id: string; children: string }) {
  return (
    <p id={id} className="mt-1.5 text-sm font-medium text-sea-deep">
      {children}
    </p>
  )
}

interface FieldProps {
  id: string
  label: string
  value: string
  onChange: (v: string) => void
  error?: string
  type?: string
  autoComplete?: string
}

function Field({ id, label, value, onChange, error, type = 'text', autoComplete }: FieldProps) {
  return (
    <div>
      <Label htmlFor={id}>{label}</Label>
      <Input
        id={id}
        name={id}
        type={type}
        autoComplete={autoComplete}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? `${id}-error` : undefined}
        className="mt-1.5 h-11 bg-surface text-base"
      />
      {error && <ErrorText id={`${id}-error`}>{error}</ErrorText>}
    </div>
  )
}
