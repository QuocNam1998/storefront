import type { ReactNode } from 'react'
import { ShopLayout } from '@/components/ShopLayout'
import { getCatalog } from '@/lib/db'

export default function Layout({ children }: { children: ReactNode }) {
  // The sidebar shows no category links if the catalog can't be read. The page itself shows the error.
  return <ShopLayout catalog={getCatalog().catch(() => null)}>{children}</ShopLayout>
}
