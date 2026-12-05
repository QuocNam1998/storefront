'use client'

import { ProductGrid } from '@/components/ProductGrid'
import { CategoryIconRow } from '@/components/SiteChrome'
import { dealProducts, type Catalog } from '@/data/catalog'

export function Deals({ catalog }: { catalog: Catalog }) {
  const deals = dealProducts(catalog)
  return (
    <div>
      <CategoryIconRow catalog={catalog} />
      <h1 className="text-3xl font-semibold sm:text-4xl">Ưu đãi</h1>
      <p className="mt-2 text-ink-soft">Sản phẩm đang giảm giá tuần này. Giá ưu đãi áp dụng cho từng quy cách được ghi rõ.</p>
      <section aria-label="Kết quả" className="mt-6">
        <p className="text-sm text-ink-soft">{deals.length} sản phẩm</p>
        <ProductGrid products={deals} />
      </section>
    </div>
  )
}
