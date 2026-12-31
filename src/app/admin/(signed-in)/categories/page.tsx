import { AdminListSkeleton } from '@/components/Skeletons'
import { WhenReady } from '@/components/WhenReady'
import { requireAdmin } from '@/lib/admin-session'
import { listCategories } from '@/lib/categories'
import { Categories } from '@/views/admin/Categories'

export default async function Page() {
  await requireAdmin()
  return (
    <WhenReady data={listCategories()} fallback={<AdminListSkeleton />}>
      {(categories) => <Categories categories={categories} />}
    </WhenReady>
  )
}
