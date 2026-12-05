import { TileGridSkeleton } from '@/components/Skeletons'
import { WhenReady } from '@/components/WhenReady'
import { getCatalog } from '@/lib/db'
import { Deals } from '@/views/Deals'

export default function Page() {
  return <WhenReady data={getCatalog()} fallback={<TileGridSkeleton />}>{(catalog) => <Deals catalog={catalog} />}</WhenReady>
}
