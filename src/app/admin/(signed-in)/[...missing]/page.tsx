import { notFound } from 'next/navigation'
import { requireAdmin } from '@/lib/admin-session'

// Unknown admin addresses land here, so their not found page keeps the admin frame (decision 0013).
export default async function Page() {
  await requireAdmin()
  notFound()
}
