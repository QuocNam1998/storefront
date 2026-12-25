'use client'

import { Plus } from 'lucide-react'
import Link from 'next/link'
import { useRef, useState, useTransition } from 'react'
import { ConfirmButton, MoveButtons } from '@/components/admin/AdminControls'
import { Button } from '@/components/ui/button'
import { moveCategory, removeCategory } from '@/lib/admin-actions'
import { SAVE_FAILED } from '@/lib/admin-forms'
import type { AdminCategory } from '@/lib/categories'

interface DeleteProps {
  name: string
  /** What has to move first, or nothing when the category is empty and can go. */
  blocker: string | null
  onDelete: () => void
  disabled: boolean
}

/** Xóa with its confirmation for an empty category, or what has to be moved first for one that isn't (R23). */
function DeleteControl({ name, blocker, onDelete, disabled }: DeleteProps) {
  if (blocker) return <p className="text-sm text-ink-soft">{blocker}</p>
  return (
    <ConfirmButton
      label="Xóa"
      name={name}
      cancel="Hủy"
      question={`Xóa ${name}?`}
      detail="Danh mục sẽ không còn trong cửa hàng."
      disabled={disabled}
      onConfirm={onDelete}
    />
  )
}

interface Props {
  categories: AdminCategory[]
}

/** The store categories and their subcategories in order, with product counts, reordering and deleting (R20, R21, R23, R33). */
export function Categories({ categories: first }: Props) {
  const heading = useRef<HTMLHeadingElement>(null)
  const [categories, setCategories] = useState(first)
  const [message, setMessage] = useState('')
  const [pending, startChanging] = useTransition()

  const change = (send: () => Promise<{ categories: AdminCategory[]; message: string }>) => {
    if (pending) return
    setMessage('')
    startChanging(async () => {
      const answer = await send().catch(() => null)
      startChanging(() => {
        if (!answer) return setMessage(SAVE_FAILED)
        setCategories(answer.categories)
        setMessage(answer.message)
      })
    })
  }

  const order = (ids: number[]) => change(async () => ({ categories: await moveCategory(ids), message: '' }))
  const remove = (id: number, name: string) =>
    change(async () => {
      const { deleted, categories } = await removeCategory(id)
      // The row and its button are gone, so the page heading takes focus.
      if (deleted) heading.current?.focus()
      return { categories, message: deleted ? `Đã xóa ${name}.` : `Không xóa được ${name}: danh mục không còn trống.` }
    })

  return (
    <div className="mx-auto max-w-7xl px-4 pt-8 sm:px-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 ref={heading} tabIndex={-1} className="rounded-sm text-3xl font-semibold">
          Danh mục
        </h1>
        <Button asChild size="lg">
          <Link href="/admin/categories/new">
            <Plus aria-hidden="true" />
            Thêm danh mục
          </Link>
        </Button>
      </div>
      <p role="status" className="mt-3 font-medium text-sea-deep">
        {message}
      </p>

      <ul className="mt-3 max-w-3xl space-y-4">
        {categories.map((c) => (
          <li key={c.id}>
            <section aria-labelledby={`category-${c.id}`} className="rounded-2xl border border-line bg-surface p-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h2 id={`category-${c.id}`} className="text-xl font-semibold">
                  <Link href={`/admin/categories/${c.id}`} className="rounded-sm text-sea hover:underline">
                    {c.name}
                  </Link>
                </h2>
                <MoveButtons name={c.name} id={c.id} ids={categories.map((x) => x.id)} onOrder={order} />
              </div>
              <div className="mt-2">
                <DeleteControl
                  name={c.name}
                  blocker={c.subcategories.length > 0 ? `Chuyển hoặc xóa ${c.subcategories.length} danh mục con trước khi xóa.` : null}
                  onDelete={() => remove(c.id, c.name)}
                  disabled={pending}
                />
              </div>

              {c.subcategories.length === 0 ? (
                <p className="mt-4">Chưa có danh mục con.</p>
              ) : (
                <ul className="mt-4 divide-y divide-line border-t border-line">
                  {c.subcategories.map((s) => (
                    <li key={s.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                      <div className="min-w-0 space-y-1">
                        <Link href={`/admin/categories/${s.id}`} className="rounded-sm font-semibold text-sea hover:underline">
                          {s.name}
                        </Link>
                        <p className="text-sm text-ink-soft tabular-nums">{s.products} sản phẩm</p>
                        <DeleteControl
                          name={s.name}
                          blocker={s.products > 0 ? `Chuyển ${s.products} sản phẩm sang danh mục con khác trước khi xóa.` : null}
                          onDelete={() => remove(s.id, s.name)}
                          disabled={pending}
                        />
                      </div>
                      <MoveButtons name={s.name} id={s.id} ids={c.subcategories.map((x) => x.id)} onOrder={order} />
                    </li>
                  ))}
                </ul>
              )}

              <Button asChild variant="outline" size="lg" className="mt-4">
                <Link href={`/admin/categories/new?parent=${c.slug}`}>
                  <Plus aria-hidden="true" />
                  Thêm danh mục con<span className="sr-only"> vào {c.name}</span>
                </Link>
              </Button>
            </section>
          </li>
        ))}
      </ul>
    </div>
  )
}
