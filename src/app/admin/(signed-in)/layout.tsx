import type { ReactNode } from 'react'
import { AdminChrome } from '@/components/admin/AdminChrome'
import { requireAdmin } from '@/lib/admin-session'
import { isStoreOpen } from '@/lib/db'

export default async function SignedInLayout({ children }: { children: ReactNode }) {
  await requireAdmin()
  // Read alongside the page. If it fails, the control is left out and the page shows the error.
  return <AdminChrome storeOpen={isStoreOpen().catch(() => null)}>{children}</AdminChrome>
}
