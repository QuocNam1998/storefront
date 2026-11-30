import { TileGridSkeleton } from '@/components/Skeletons'
import { WhenReady } from '@/components/WhenReady'
import { getCatalog } from '@/lib/db'
import { Home } from '@/views/Home'

export default function Page() {
  return <WhenReady data={getCatalog()} fallback={<TileGridSkeleton />}>{(catalog) => <Home catalog={catalog} />}</WhenReady>
}
