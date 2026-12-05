'use client'

import { Button } from '@/components/ui/button'

export function LoadError() {
  return (
    <div className="mx-auto max-w-7xl px-4 pt-8 sm:px-6">
      <h1 className="text-3xl font-semibold sm:text-4xl">Không tải được trang. Vui lòng thử lại.</h1>
      <Button size="xl" className="mt-8" onClick={() => window.location.reload()}>
        Thử lại
      </Button>
    </div>
  )
}
