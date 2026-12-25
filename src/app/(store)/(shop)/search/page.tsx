import { TileGridSkeleton } from '@/components/Skeletons'
import { WhenReady } from '@/components/WhenReady'
import { getCatalog } from '@/lib/db'
import { Search } from '@/views/Search'

// The search lives in the address, so the results are rendered for each request.
export const dynamic = 'force-dynamic'

export default function Page() {
  return <WhenReady data={getCatalog()} fallback={<TileGridSkeleton />}>{(catalog) => <Search catalog={catalog} />}</WhenReady>
}
