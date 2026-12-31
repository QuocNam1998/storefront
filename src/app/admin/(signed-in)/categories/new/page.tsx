import { AdminFormSkeleton } from '@/components/Skeletons'
import { WhenReady } from '@/components/WhenReady'
import { requireAdmin } from '@/lib/admin-session'
import { listCategories } from '@/lib/categories'
import { AdminCategory } from '@/views/admin/Category'

/** A new store category, or with ?parent= a new subcategory, its store category chosen when the address names one. */
export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await requireAdmin()
  const { parent } = await searchParams
  return (
    <WhenReady data={listCategories()} fallback={<AdminFormSkeleton />}>
      {(categories) => {
        const chosen = categories.find((c) => c.slug === parent)
        return (
          <AdminCategory
            category={{ id: null, form: { name: '', slug: '', parent: chosen ? chosen.slug : '' } }}
            isSubcategory={parent !== undefined}
            parents={categories}
          />
        )
      }}
    </WhenReady>
  )
}
