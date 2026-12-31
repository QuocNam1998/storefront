'use client'

import { LoadError } from '@/views/LoadError'

export default function ErrorPage() {
  return (
    <>
      {/* Admin pages are never indexed, and an error page that went out with a 200 behind a skeleton least of all. */}
      <meta name="robots" content="noindex" />
      <LoadError />
    </>
  )
}
