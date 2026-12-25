import { AdminListSkeleton } from '@/components/Skeletons'
import { WhenReady } from '@/components/WhenReady'
import { requireAdmin } from '@/lib/admin-session'
import { listOrders, type OrderFilter } from '@/lib/orders'
import { ORDER_STATUS } from '@/lib/store'
import { Orders } from '@/views/admin/Orders'

const isFilter = (value: unknown): value is OrderFilter =>
  value === 'open' || value === 'all' || (typeof value === 'string' && Object.hasOwn(ORDER_STATUS, value))

/** The orders list, with the filter, search and page its address names. Anything else starts from the open orders (R26). */
export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await requireAdmin()
  const params = await searchParams
  const filter = isFilter(params.status) ? params.status : 'open'
  const q = typeof params.q === 'string' ? params.q.trim() : ''
  const page = Math.max(1, Number.parseInt(String(params.page), 10) || 1)
  return (
    <WhenReady data={listOrders({ filter, q, page })} fallback={<AdminListSkeleton />}>
      {(list) => <Orders list={list} filter={filter} q={q} page={page} />}
    </WhenReady>
  )
}
