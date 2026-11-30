import { notFound } from 'next/navigation'
import { TileGridSkeleton } from '@/components/Skeletons'
import { WhenReady } from '@/components/WhenReady'
import { getCategoryBySlug } from '@/data/catalog'
import { getCatalog } from '@/lib/db'
import { Category } from '@/views/Category'

// The filter, sort and in-stock option live in the address, so the list is rendered for each request.
export const dynamic = 'force-dynamic'

export default async function Page({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params
  return (
    <WhenReady data={getCatalog()} fallback={<TileGridSkeleton />}>
      {(catalog) => {
        const category = getCategoryBySlug(catalog, slug)
        return category ? <Category catalog={catalog} category={category} /> : notFound()
      }}
    </WhenReady>
  )
}
