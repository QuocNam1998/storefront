import type { Catalog, Product } from '@/data/catalog'

/** Drops Vietnamese accents and case, so "Nước" and "nuoc" compare equal. đ is its own letter, not an accented d, so it needs its own rule. */
export function fold(text: string): string {
  return text.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[đĐ]/g, 'd').toLowerCase().trim()
}

/** Products whose name, subcategory or description contains the query, name matches first. */
export function searchProducts(catalog: Catalog, query: string): Product[] {
  const q = fold(query)
  if (!q) return []
  const subcategoryNames = new Map(catalog.categories.flatMap((c) => c.subcategories).map((s) => [s.slug, s.name]))
  const byName = catalog.products.filter((p) => fold(p.name).includes(q))
  const byOther = catalog.products.filter(
    (p) => !byName.includes(p) && fold(`${subcategoryNames.get(p.subcategorySlug)} ${p.description}`).includes(q),
  )
  return [...byName, ...byOther]
}
