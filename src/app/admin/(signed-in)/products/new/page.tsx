import { AdminFormSkeleton } from '@/components/Skeletons'
import { WhenReady } from '@/components/WhenReady'
import { requireAdmin } from '@/lib/admin-session'
import { listCategories } from '@/lib/categories'
import { newProductPlace } from '@/lib/products'
import { AdminProduct } from '@/views/admin/Product'

export default async function Page() {
  await requireAdmin()
  return (
    <WhenReady data={Promise.all([newProductPlace(), listCategories()])} fallback={<AdminFormSkeleton />}>
      {([place, categories]) => (
        <AdminProduct
          product={{ id: null, hidden: false, image: null, form: { name: '', slug: '', subcategory: '', description: '', origin: '', storage: '', brand: '', place: String(place) } }}
          categories={categories}
          packs={[]}
        />
      )}
    </WhenReady>
  )
}
