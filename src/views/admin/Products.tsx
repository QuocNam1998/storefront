'use client'

import { Plus } from 'lucide-react'
import Form from 'next/form'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectGroup, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import type { Category } from '@/data/catalog'
import type { ProductRow } from '@/lib/products'
import { fold } from '@/lib/search'

const ALL = 'all'

function productsAddress(category: string, q: string): string {
  const params = new URLSearchParams()
  if (category) params.set('category', category)
  if (q) params.set('q', q)
  const query = params.toString()
  return query ? `/admin/products?${query}` : '/admin/products'
}

/** The products in this store category or subcategory, if one is chosen, whose name holds the search, accents and case aside (R6). */
function shown(products: ProductRow[], category: string, q: string): ProductRow[] {
  const query = fold(q)
  return products.filter(
    (p) => (!category || p.categorySlug === category || p.subcategorySlug === category) && fold(p.name).includes(query),
  )
}

function ProductRows({ products }: { products: ProductRow[] }) {
  if (products.length === 0) return <p className="mt-6 text-lg">Không có sản phẩm nào phù hợp.</p>
  return (
    <ul className="mt-6 divide-y divide-line overflow-hidden rounded-2xl border border-line bg-surface">
      {products.map((p) => (
        <li key={p.id} className="relative px-4 py-3 hover:bg-mist">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            {/* The name is the link, and the whole row opens it. */}
            <Link href={`/admin/products/${p.id}`} className="rounded-sm font-semibold text-sea after:absolute after:inset-0 hover:underline">
              {p.name}
            </Link>
            {p.hidden && <Badge variant="outline">Đã ẩn</Badge>}
            {!p.forSale && <Badge variant="outline">Không bán</Badge>}
          </div>
          <p className="mt-1 text-sm text-ink-soft">
            {p.subcategory} · {p.packs} gói · Tồn kho <span className="tabular-nums">{p.stock}</span>
          </p>
        </li>
      ))}
    </ul>
  )
}

/** Every product, hidden ones included, narrowed by category and a name search kept in the address (R6, R33). */
export function Products({ products, categories, category, q }: { products: ProductRow[]; categories: Category[]; category: string; q: string }) {
  const router = useRouter()
  return (
    <div className="mx-auto max-w-7xl px-4 pt-8 sm:px-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-3xl font-semibold">Sản phẩm</h1>
        <Button asChild size="lg">
          <Link href="/admin/products/new">
            <Plus aria-hidden="true" />
            Thêm sản phẩm
          </Link>
        </Button>
      </div>

      <div className="mt-6 flex max-w-3xl flex-wrap items-end gap-x-4 gap-y-3">
        <div className="w-full sm:w-64">
          <Label htmlFor="category">Danh mục</Label>
          <Select value={category || ALL} onValueChange={(v) => router.push(productsAddress(v === ALL ? '' : v, q))}>
            <SelectTrigger id="category" className="mt-1.5 w-full bg-surface text-base data-[size=default]:h-11">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={ALL}>Tất cả danh mục</SelectItem>
              {categories.map((c) => (
                <SelectGroup key={c.slug}>
                  <SelectItem value={c.slug} className="font-semibold">
                    {c.name}
                  </SelectItem>
                  {c.subcategories.map((s) => (
                    <SelectItem key={s.slug} value={s.slug} className="pl-5">
                      {s.name}
                    </SelectItem>
                  ))}
                </SelectGroup>
              ))}
            </SelectContent>
          </Select>
        </div>
        <Form action="/admin/products" role="search" className="flex min-w-0 flex-1 basis-64 gap-2">
          {category && <input type="hidden" name="category" value={category} />}
          <label htmlFor="product-search" className="sr-only">
            Tìm theo tên sản phẩm
          </label>
          <Input key={q} id="product-search" name="q" type="search" defaultValue={q} placeholder="Tên sản phẩm" className="h-11 rounded-xl bg-surface text-base" />
          <Button type="submit" size="lg" className="h-11 px-5">
            Tìm
          </Button>
        </Form>
      </div>

      <ProductRows products={shown(products, category, q)} />
    </div>
  )
}
