'use client'

import { ChevronLeft } from 'lucide-react'
import Link from 'next/link'
import { useRef, useState, type FormEvent } from 'react'
import { SaveRow } from '@/components/admin/AdminControls'
import { UnsavedNotice } from '@/components/admin/UnsavedNotice'
import { useSave } from '@/components/admin/useSave'
import { ErrorText, Field } from '@/components/FormField'
import { Checkbox } from '@/components/ui/checkbox'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { savePackForm } from '@/lib/admin-actions'
import { isChanged, UNITS, type PackField, type PackForm } from '@/lib/admin-forms'

const UNIT_TEXT: Record<(typeof UNITS)[number], string> = { g: 'Gam (g)', ml: 'Mililít (ml)', item: 'Đếm theo cái, cuộn…' }

function UnitField({ value, onChange, error }: { value: string; onChange: (v: string) => void; error?: string }) {
  return (
    <div>
      <Label htmlFor="unit">Đơn vị</Label>
      <Select value={value} onValueChange={onChange}>
        <SelectTrigger
          id="unit"
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? 'unit-error' : undefined}
          className="mt-1.5 w-full bg-surface text-base data-[size=default]:h-11"
        >
          <SelectValue placeholder="Chọn đơn vị" />
        </SelectTrigger>
        <SelectContent>
          {UNITS.map((u) => (
            <SelectItem key={u} value={u}>
              {UNIT_TEXT[u]}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      {error && <ErrorText id="unit-error">{error}</ErrorText>}
    </div>
  )
}

interface Props {
  product: { id: number; name: string }
  /** A new pack has no id until its first save. */
  pack: { id: number | null; form: PackForm }
}

/** Adds a pack to a product or edits one: every field the store shows, plus SKU, barcode and whether it's for sale (R10, R11, R15, R19). */
export function AdminPack({ product, pack }: Props) {
  const formRef = useRef<HTMLFormElement>(null)
  const [id, setId] = useState(pack.id)
  const [title, setTitle] = useState(pack.id === null ? 'Thêm gói' : pack.form.label)
  const [form, setForm] = useState(pack.form)
  const [savedForm, setSavedForm] = useState(pack.form)
  const { pending, errors, message, save } = useSave<PackField>(formRef)

  const set = (key: Exclude<keyof PackForm, 'forSale'>) => (value: string) => setForm((f) => ({ ...f, [key]: value }))

  const onSubmit = (e: FormEvent) => {
    e.preventDefault()
    save(
      () => savePackForm(product.id, id, form),
      (saved) => {
        setSavedForm(form)
        setTitle(form.label.trim())
        // A pack just added stays on this page, which is now its edit page.
        if (id === null) {
          setId(saved)
          window.history.replaceState(null, '', `/admin/products/${product.id}/packs/${saved}`)
        }
      },
    )
  }

  return (
    <div className="mx-auto max-w-7xl px-4 pt-6 sm:px-6">
      <Link href={`/admin/products/${product.id}`} className="inline-flex items-center gap-1 rounded-sm font-semibold text-sea hover:underline">
        <ChevronLeft aria-hidden="true" className="size-4" />
        {product.name}
      </Link>
      <h1 className="mt-3 text-3xl font-semibold">{title}</h1>

      <form ref={formRef} onSubmit={onSubmit} noValidate className="mt-6 max-w-2xl space-y-6">
        <div className="space-y-5 rounded-2xl border border-line bg-surface p-5">
          <Field id="label" label="Tên gói" value={form.label} onChange={set('label')} error={errors.label} />
          <div className="grid gap-5 sm:grid-cols-2">
            <Field id="size" label="Kích cỡ" value={form.size} onChange={set('size')} error={errors.size} inputMode="decimal" />
            <UnitField value={form.unit} onChange={set('unit')} error={errors.unit} />
          </div>
          {form.unit === 'item' && <Field id="itemName" label="Tên một cái, ví dụ cuộn (không bắt buộc)" value={form.itemName} onChange={set('itemName')} />}
          <div className="grid gap-5 sm:grid-cols-2">
            <Field id="price" label="Giá (₫)" value={form.price} onChange={set('price')} error={errors.price} inputMode="numeric" />
            <Field id="dealPrice" label="Giá khuyến mãi (₫, không bắt buộc)" value={form.dealPrice} onChange={set('dealPrice')} error={errors.dealPrice} inputMode="numeric" />
          </div>
          <Field id="stock" label="Tồn kho" value={form.stock} onChange={set('stock')} error={errors.stock} inputMode="numeric" />
          <div className="grid gap-5 sm:grid-cols-2">
            <Field id="sku" label="Mã SKU" value={form.sku} onChange={set('sku')} error={errors.sku} />
            <Field id="barcode" label="Mã vạch (không bắt buộc)" value={form.barcode} onChange={set('barcode')} />
          </div>
          <div className="flex items-center gap-2.5">
            <Checkbox
              id="forSale"
              checked={form.forSale}
              onCheckedChange={(v) => setForm((f) => ({ ...f, forSale: v === true }))}
              className="size-5 border-input bg-surface"
            />
            <Label htmlFor="forSale" className="font-normal">
              Đang bán trong cửa hàng
            </Label>
          </div>
        </div>
        <SaveRow pending={pending} message={message} />
      </form>
      <UnsavedNotice unsaved={isChanged(form, savedForm)} />
    </div>
  )
}
