import { notFound } from 'next/navigation'
import { AdminFormSkeleton } from '@/components/Skeletons'
import { WhenReady } from '@/components/WhenReady'
import { requireAdmin } from '@/lib/admin-session'
import { getCategoryForAdmin, listCategories } from '@/lib/categories'
import { AdminCategory } from '@/views/admin/Category'

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  await requireAdmin()
  const { id } = await params
  if (!/^\d{1,9}$/.test(id)) notFound()
  return (
    <WhenReady data={Promise.all([getCategoryForAdmin(Number(id)), listCategories()])} fallback={<AdminFormSkeleton />}>
      {([category, categories]) =>
        category ? <AdminCategory category={category} isSubcategory={category.form.parent !== ''} parents={categories} /> : notFound()
      }
    </WhenReady>
  )
}
