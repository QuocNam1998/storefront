'use client'

import { ChevronLeft } from 'lucide-react'
import Link from 'next/link'
import { useRef, useState, type FormEvent } from 'react'
import { SaveRow } from '@/components/admin/AdminControls'
import { useSave } from '@/components/admin/useSave'
import { ErrorText, Field } from '@/components/FormField'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { saveCategoryForm } from '@/lib/admin-actions'
import { slugify, type CategoryField, type CategoryForm } from '@/lib/admin-forms'

/** Only store categories can be a subcategory's parent (R22). */
function ParentField({ parents, value, onChange, error }: { parents: { slug: string; name: string }[]; value: string; onChange: (v: string) => void; error?: string }) {
  return (
    <div>
      <Label htmlFor="parent">Thuộc danh mục</Label>
      <Select value={value} onValueChange={onChange}>
        <SelectTrigger
          id="parent"
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? 'parent-error' : undefined}
          className="mt-1.5 w-full bg-surface text-base data-[size=default]:h-11"
        >
          <SelectValue placeholder="Chọn danh mục cửa hàng" />
        </SelectTrigger>
        <SelectContent>
          {parents.map((p) => (
            <SelectItem key={p.slug} value={p.slug}>
              {p.name}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      {error && <ErrorText id="parent-error">{error}</ErrorText>}
    </div>
  )
}

interface Props {
  /** A new category has no id until its first save. */
  category: { id: number | null; form: CategoryForm }
  /** A subcategory chooses its store category; a store category has no parent to choose. */
  isSubcategory: boolean
  /** The store categories, for a subcategory's parent choice. */
  parents: { slug: string; name: string }[]
}

/** Adds a store category or a subcategory, or edits one: its name, its slug and a subcategory's store category (R21, R22). */
export function AdminCategory({ category, isSubcategory, parents }: Props) {
  const formRef = useRef<HTMLFormElement>(null)
  const [id, setId] = useState(category.id)
  const [title, setTitle] = useState(category.id !== null ? category.form.name : isSubcategory ? 'Thêm danh mục con' : 'Thêm danh mục')
  const [form, setForm] = useState(category.form)
  // A new category's slug follows its name until Thy types her own (R8, R21).
  const [ownSlug, setOwnSlug] = useState(category.id !== null)
  const { pending, errors, message, save } = useSave<CategoryField>(formRef)

  const set = (key: keyof CategoryForm) => (value: string) => setForm((f) => ({ ...f, [key]: value }))
  const setName = (name: string) => setForm((f) => ({ ...f, name, slug: ownSlug ? f.slug : slugify(name) }))
  const setSlug = (slug: string) => {
    setOwnSlug(true)
    set('slug')(slug)
  }

  const onSubmit = (e: FormEvent) => {
    e.preventDefault()
    save(
      () => saveCategoryForm(id, isSubcategory, form),
      (saved) => {
        setTitle(form.name.trim())
        // A category just added stays on this page, which is now its edit page.
        if (id === null) {
          setId(saved)
          // Once saved, the slug is the store's address, so renaming no longer changes it.
          setOwnSlug(true)
          window.history.replaceState(null, '', `/admin/categories/${saved}`)
        }
      },
    )
  }

  return (
    <div className="mx-auto max-w-7xl px-4 pt-6 sm:px-6">
      <Link href="/admin/categories" className="inline-flex items-center gap-1 rounded-sm font-semibold text-sea hover:underline">
        <ChevronLeft aria-hidden="true" className="size-4" />
        Danh mục
      </Link>
      <h1 className="mt-3 text-3xl font-semibold">{title}</h1>

      <form ref={formRef} onSubmit={onSubmit} noValidate className="mt-6 max-w-2xl space-y-6">
        <div className="space-y-5 rounded-2xl border border-line bg-surface p-5">
          <Field id="name" label="Tên danh mục" value={form.name} onChange={setName} error={errors.name} />
          <Field id="slug" label="Đường dẫn" value={form.slug} onChange={setSlug} error={errors.slug} />
          {isSubcategory && <ParentField parents={parents} value={form.parent} onChange={set('parent')} error={errors.parent} />}
        </div>
        <SaveRow pending={pending} message={message} />
      </form>
    </div>
  )
}
