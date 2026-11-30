import { ProductTile } from '@/components/ProductTile'
import { GRID_CLASSES } from '@/components/Skeletons'
import type { Product } from '@/data/catalog'

export function ProductGrid({ products }: { products: Product[] }) {
  return (
    <ul className={GRID_CLASSES}>
      {products.map((p) => (
        <li key={p.id} className="grid">
          <ProductTile product={p} />
        </li>
      ))}
    </ul>
  )
}
