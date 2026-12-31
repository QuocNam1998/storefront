import { notFound } from 'next/navigation'
import { AdminFormSkeleton } from '@/components/Skeletons'
import { WhenReady } from '@/components/WhenReady'
import { requireAdmin } from '@/lib/admin-session'
import { getPackForAdmin } from '@/lib/products'
import { AdminPack } from '@/views/admin/Pack'

export default async function Page({ params }: { params: Promise<{ id: string; packId: string }> }) {
  await requireAdmin()
  const { id, packId } = await params
  if (!/^\d{1,9}$/.test(id) || !/^\d{1,9}$/.test(packId)) notFound()
  return (
    <WhenReady data={getPackForAdmin(Number(id), Number(packId))} fallback={<AdminFormSkeleton />}>
      {(page) => (page ? <AdminPack product={page.product} pack={page} /> : notFound())}
    </WhenReady>
  )
}
