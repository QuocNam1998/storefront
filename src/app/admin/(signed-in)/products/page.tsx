import { AdminListSkeleton } from '@/components/Skeletons'
import { WhenReady } from '@/components/WhenReady'
import { requireAdmin } from '@/lib/admin-session'
import { listCategories } from '@/lib/categories'
import { listProducts } from '@/lib/products'
import { Products } from '@/views/admin/Products'

/** The products list, narrowed by the category and search its address names (R6). */
export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await requireAdmin()
  const params = await searchParams
  const q = typeof params.q === 'string' ? params.q.trim() : ''
  return (
    <WhenReady data={Promise.all([listProducts(), listCategories()])} fallback={<AdminListSkeleton />}>
      {([products, categories]) => {
        const slugs = categories.flatMap((c) => [c.slug, ...c.subcategories.map((s) => s.slug)])
        const category = typeof params.category === 'string' && slugs.includes(params.category) ? params.category : ''
        return <Products products={products} categories={categories} category={category} q={q} />
      }}
    </WhenReady>
  )
}
