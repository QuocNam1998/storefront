import { notFound } from 'next/navigation'
import { OrderSkeleton } from '@/components/Skeletons'
import { WhenReady } from '@/components/WhenReady'
import { requireAdmin } from '@/lib/admin-session'
import { getOrderByNumber } from '@/lib/orders'
import { AdminOrder } from '@/views/admin/Order'

export default async function Page({ params }: { params: Promise<{ number: string }> }) {
  await requireAdmin()
  const { number } = await params
  return (
    <WhenReady data={getOrderByNumber(number)} fallback={<OrderSkeleton />}>
      {(order) => (order ? <AdminOrder order={order} /> : notFound())}
    </WhenReady>
  )
}
