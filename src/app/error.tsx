'use client'

import { LoadError } from '@/views/LoadError'

export default function ErrorPage() {
  return (
    <>
      {/* Keeps the error page out of search results, even when it went out with a 200 behind a skeleton (R33). */}
      <meta name="robots" content="noindex" />
      <LoadError />
    </>
  )
}
