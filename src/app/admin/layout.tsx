import type { Metadata } from 'next'
import type { ReactNode } from 'react'
import '@/index.css'

export { viewport } from '@/app/(store)/layout'

// Search engines are told to leave every admin page alone, the sign-in page included (R5).
export const metadata: Metadata = {
  title: 'Quản lý · Cửa hàng của Thy',
  icons: { icon: { url: '/favicon.svg', type: 'image/svg+xml' } },
  robots: { index: false, follow: false },
}

export default function AdminLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="vi">
      <body>{children}</body>
    </html>
  )
}
