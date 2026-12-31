import { notFound } from 'next/navigation'
import { OrderSkeleton } from '@/components/Skeletons'
import { WhenReady } from '@/components/WhenReady'
import { getOrder } from '@/lib/orders'
import { OrderConfirmation } from '@/views/OrderConfirmation'

export default async function Page({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params
  return (
    <WhenReady data={getOrder(code)} fallback={<OrderSkeleton />}>
      {(order) => (order ? <OrderConfirmation order={order} /> : notFound())}
    </WhenReady>
  )
}
