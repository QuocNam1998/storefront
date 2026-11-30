import { notFound } from 'next/navigation'
import { ProductSkeleton } from '@/components/Skeletons'
import { WhenReady } from '@/components/WhenReady'
import { getProductBySlug } from '@/data/catalog'
import { getCatalog } from '@/lib/db'
import { ProductPage } from '@/views/ProductPage'

export default async function Page({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params
  return (
    <WhenReady data={getCatalog()} fallback={<ProductSkeleton />}>
      {(catalog) => {
        // A product with no pack for sale isn't in the catalog, so its page is not found, like an unknown link (R25).
        const product = getProductBySlug(catalog, slug)
        return product ? <ProductPage catalog={catalog} product={product} /> : notFound()
      }}
    </WhenReady>
  )
}
