import { notFound } from 'next/navigation'
import { AdminFormSkeleton } from '@/components/Skeletons'
import { WhenReady } from '@/components/WhenReady'
import { requireAdmin } from '@/lib/admin-session'
import { listCategories } from '@/lib/categories'
import { getProductForAdmin, listPacks } from '@/lib/products'
import { AdminProduct } from '@/views/admin/Product'

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  await requireAdmin()
  const { id } = await params
  if (!/^\d{1,9}$/.test(id)) notFound()
  return (
    <WhenReady data={Promise.all([getProductForAdmin(Number(id)), listCategories(), listPacks(Number(id))])} fallback={<AdminFormSkeleton />}>
      {([product, categories, packs]) => (product ? <AdminProduct product={product} categories={categories} packs={packs} /> : notFound())}
    </WhenReady>
  )
}
