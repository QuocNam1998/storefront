'use client'

import { ChevronLeft, Plus } from 'lucide-react'
import Link from 'next/link'
import { useRef, useState, useTransition, type FormEvent } from 'react'
import { MoveButtons, SaveRow } from '@/components/admin/AdminControls'
import { PhotoField, type PhotoChoice } from '@/components/admin/PhotoField'
import { UnsavedNotice } from '@/components/admin/UnsavedNotice'
import { useSave } from '@/components/admin/useSave'
import { ErrorText, Field } from '@/components/FormField'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectGroup, SelectItem, SelectLabel, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Textarea } from '@/components/ui/textarea'
import type { Category } from '@/data/catalog'
import { hideProduct, movePack, saveProductForm } from '@/lib/admin-actions'
import { isChanged, SAVE_FAILED, slugify, type ProductField, type ProductForm } from '@/lib/admin-forms'
import type { AdminPack } from '@/lib/products'
import { formatPrice } from '@/lib/store'

/** Hides the product from the store or shows it again, at once and with no confirmation (R17). */
function Visibility({ id, hidden: first }: { id: number; hidden: boolean }) {
  const [hidden, setHidden] = useState(first)
  const [failed, setFailed] = useState(false)
  const [pending, startChanging] = useTransition()

  const change = () => {
    if (pending) return
    startChanging(async () => {
      const now = await hideProduct(id, !hidden).catch(() => null)
      startChanging(() => {
        setFailed(now === null)
        if (now !== null) setHidden(now)
      })
    })
  }

  return (
    <section aria-label="Hiển thị trong cửa hàng" className="flex max-w-2xl flex-wrap items-center justify-between gap-3 rounded-2xl border border-line bg-surface p-5">
      <p role="status" className="font-medium">
        {hidden ? 'Đã ẩn khỏi cửa hàng.' : 'Đang hiện trong cửa hàng.'}
        {failed && <span className="block text-sea-deep">{SAVE_FAILED}</span>}
      </p>
      <Button type="button" variant="outline" size="lg" aria-disabled={pending} onClick={change} className="aria-disabled:opacity-60">
        {hidden ? 'Hiện lại sản phẩm' : 'Ẩn sản phẩm'}
      </Button>
    </section>
  )
}

function packPrices(pack: AdminPack): string {
  const deal = pack.dealPrice === null ? '' : ` · Khuyến mãi ${formatPrice(pack.dealPrice)}`
  return `Giá ${formatPrice(pack.price)}${deal} · Tồn kho ${pack.stock}`
}

/** The product's packs in their order, those not for sale marked Ngừng bán, with Lên and Xuống to reorder them (R10, R12, R19). */
function Packs({ productId, packs: first }: { productId: number; packs: AdminPack[] }) {
  const [packs, setPacks] = useState(first)
  const [failed, setFailed] = useState(false)
  const [pending, startMoving] = useTransition()

  const order = (ids: number[]) => {
    if (pending) return
    startMoving(async () => {
      const now = await movePack(productId, ids).catch(() => null)
      startMoving(() => {
        setFailed(now === null)
        if (now) setPacks(now)
      })
    })
  }

  return (
    <section aria-labelledby="packs-heading" className="max-w-2xl rounded-2xl border border-line bg-surface p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="packs-heading" className="text-xl font-semibold">
          Gói
        </h2>
        <Button asChild variant="outline" size="lg">
          <Link href={`/admin/products/${productId}/packs/new`}>
            <Plus aria-hidden="true" />
            Thêm gói
          </Link>
        </Button>
      </div>
      {/* Always in the page, so screen readers announce the failure when it appears. */}
      <p role="status" className="font-medium text-sea-deep">
        {failed ? SAVE_FAILED : ''}
      </p>
      {packs.length === 0 ? (
        <p className="mt-4">Chưa có gói nào.</p>
      ) : (
        <ul className="mt-4 divide-y divide-line">
          {packs.map((p) => (
            <li key={p.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                  <Link href={`/admin/products/${productId}/packs/${p.id}`} className="rounded-sm font-semibold text-sea hover:underline">
                    {p.label}
                  </Link>
                  {!p.active && <Badge variant="outline">Ngừng bán</Badge>}
                </div>
                <p className="mt-1 text-sm text-ink-soft tabular-nums">{packPrices(p)}</p>
              </div>
              <MoveButtons name={p.label} id={p.id} ids={packs.map((q) => q.id)} onOrder={order} />
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}

/** Only subcategories can be chosen, under their store category's name (R22). */
function SubcategoryField({ categories, value, onChange, error }: { categories: Category[]; value: string; onChange: (v: string) => void; error?: string }) {
  return (
    <div>
      <Label htmlFor="subcategory">Danh mục con</Label>
      <Select value={value} onValueChange={onChange}>
        <SelectTrigger
          id="subcategory"
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? 'subcategory-error' : undefined}
          className="mt-1.5 w-full bg-surface text-base data-[size=default]:h-11"
        >
          <SelectValue placeholder="Chọn danh mục con" />
        </SelectTrigger>
        <SelectContent>
          {categories
            .filter((c) => c.subcategories.length > 0)
            .map((c) => (
              <SelectGroup key={c.slug}>
                <SelectLabel>{c.name}</SelectLabel>
                {c.subcategories.map((s) => (
                  <SelectItem key={s.slug} value={s.slug}>
                    {s.name}
                  </SelectItem>
                ))}
              </SelectGroup>
            ))}
        </SelectContent>
      </Select>
      {error && <ErrorText id="subcategory-error">{error}</ErrorText>}
    </div>
  )
}

interface Props {
  /** A new product has no id until its first save. */
  product: { id: number | null; hidden: boolean; image: string | null; form: ProductForm }
  categories: Category[]
  packs: AdminPack[]
}

/** Adds a product or edits one: its details, its place in the popularity order, whether the store shows it, and its packs (R7, R8, R10, R15, R17). */
export function AdminProduct({ product, categories, packs }: Props) {
  const formRef = useRef<HTMLFormElement>(null)
  const [id, setId] = useState(product.id)
  const [title, setTitle] = useState(product.id === null ? 'Thêm sản phẩm' : product.form.name)
  const [form, setForm] = useState(product.form)
  const [savedForm, setSavedForm] = useState(product.form)
  // The photo the store has now, and what the next save does with it (admin-image-feature R3, R4).
  const [savedImage, setSavedImage] = useState(product.image)
  const [photo, setPhoto] = useState<PhotoChoice>({ send: 'keep', image: product.image })
  // A new product's slug follows its name until Thy types her own (R8).
  const [ownSlug, setOwnSlug] = useState(product.id !== null)
  const { pending, errors, message, save } = useSave<ProductField>(formRef)

  const set = (key: keyof ProductForm) => (value: string) => setForm((f) => ({ ...f, [key]: value }))
  const setName = (name: string) => setForm((f) => ({ ...f, name, slug: ownSlug ? f.slug : slugify(name) }))
  const setSlug = (slug: string) => {
    setOwnSlug(true)
    set('slug')(slug)
  }

  const onSubmit = (e: FormEvent) => {
    e.preventDefault()
    save(
      () => saveProductForm(id, form, photo.send),
      (saved) => {
        setSavedForm(form)
        setSavedImage(photo.image)
        // A photo chosen or removed while the save was on its way still waits for the next save.
        setPhoto((now) => (now === photo ? { send: 'keep', image: photo.image } : now))
        setTitle(form.name.trim())
        // A product just added stays on this page, which is now its edit page.
        if (id === null) {
          setId(saved)
          // Once saved, the slug is the store's address, so renaming no longer changes it.
          setOwnSlug(true)
          window.history.replaceState(null, '', `/admin/products/${saved}`)
        }
      },
    )
  }

  return (
    <div className="mx-auto max-w-7xl px-4 pt-6 sm:px-6">
      <Link href="/admin/products" className="inline-flex items-center gap-1 rounded-sm font-semibold text-sea hover:underline">
        <ChevronLeft aria-hidden="true" className="size-4" />
        Sản phẩm
      </Link>
      <h1 className="mt-3 text-3xl font-semibold">{title}</h1>

      <div className="mt-6 space-y-6">
        {id !== null && <Visibility id={id} hidden={product.hidden} />}

        <form ref={formRef} onSubmit={onSubmit} noValidate className="max-w-2xl space-y-6">
          <div className="space-y-5 rounded-2xl border border-line bg-surface p-5">
            <PhotoField
              product={{
                name: form.name,
                categorySlug: categories.find((c) => c.subcategories.some((s) => s.slug === form.subcategory))?.slug ?? '',
                subcategorySlug: form.subcategory,
              }}
              photo={photo}
              saved={savedImage !== null}
              onChange={setPhoto}
            />
            <Field id="name" label="Tên sản phẩm" value={form.name} onChange={setName} error={errors.name} />
            <Field id="slug" label="Đường dẫn" value={form.slug} onChange={setSlug} error={errors.slug} />
            <SubcategoryField categories={categories} value={form.subcategory} onChange={set('subcategory')} error={errors.subcategory} />
            <div>
              <Label htmlFor="description">Mô tả (không bắt buộc)</Label>
              <Textarea id="description" value={form.description} onChange={(e) => set('description')(e.target.value)} className="mt-1.5 bg-surface text-base" />
            </div>
            <Field id="origin" label="Xuất xứ (không bắt buộc)" value={form.origin} onChange={set('origin')} />
            <Field id="storage" label="Bảo quản (không bắt buộc)" value={form.storage} onChange={set('storage')} />
            <Field id="brand" label="Thương hiệu (không bắt buộc)" value={form.brand} onChange={set('brand')} />
            <Field id="place" label="Thứ tự phổ biến" value={form.place} onChange={set('place')} error={errors.place} inputMode="numeric" />
          </div>
          <SaveRow pending={pending} message={message} />
        </form>

        {id !== null && <Packs productId={id} packs={packs} />}
      </div>
      <UnsavedNotice unsaved={isChanged(form, savedForm) || photo.image !== savedImage} />
    </div>
  )
}
