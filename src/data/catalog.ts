import {
  BadgePercent,
  Candy,
  Cookie,
  CupSoda,
  Droplet,
  Flower2,
  Leaf,
  Milk,
  Nut,
  Package,
  Popcorn,
  Scroll,
  ShowerHead,
  SprayCan,
  TreePalm,
  Wheat,
  type LucideIcon,
} from 'lucide-react'

export type Unit = 'g' | 'ml' | 'item'

export interface Subcategory {
  slug: string
  name: string
}

export interface Category {
  slug: string
  name: string
  subcategories: Subcategory[]
}

export interface Pack {
  id: number
  label: string
  price: number // whole đồng, the deal price while the pack is on a deal
  wasPrice?: number // the regular price, set only while the pack is on a deal
  amount: number // total, in `unit`
  unit: Unit
  itemLabel?: string // what one item is called, for unit = 'item'
  stock: number // in packs
}

export interface Product {
  id: number
  slug: string
  name: string
  categorySlug: string
  subcategorySlug: string
  description: string
  origin?: string // where it comes from, set only once entered
  storage?: string // how to store it, set only once entered
  /** Only the packs for sale, in their order. A product with none isn't in the catalog. */
  packs: Pack[]
  image: string | null
}

/** Everything for sale, as the database holds it. Products are in popularity order, the default sort. */
export interface Catalog {
  categories: Category[]
  products: Product[]
}

// A category's color and a subcategory's icon are part of the store's look, not its data, so they're matched by slug.
// Class names are written out in full so Tailwind finds them.
const CATEGORY_LOOKS = new Map([
  ['do-an-vat', { tint: 'bg-tint-snacks', iconColor: 'text-icon-snacks' }],
  ['nuoc-uong', { tint: 'bg-tint-drinks', iconColor: 'text-icon-drinks' }],
  ['nhu-yeu-pham', { tint: 'bg-tint-essentials', iconColor: 'text-icon-essentials' }],
  ['trai-cay', { tint: 'bg-tint-fruit', iconColor: 'text-icon-fruit' }],
  ['lam-vuon-nong-trai', { tint: 'bg-tint-garden', iconColor: 'text-icon-garden' }],
])
const NEUTRAL_LOOK = { tint: 'bg-mist', iconColor: 'text-ink-soft' }

const SUBCATEGORY_ICONS = new Map<string, LucideIcon>([
  ['snack-khoai-tay', Popcorn],
  ['banh-quy-banh-gao', Cookie],
  ['hat-trai-cay-say', Nut],
  ['keo', Candy],
  ['nuoc-suoi', Droplet],
  ['nuoc-co-ga', CupSoda],
  ['nuoc-ep-sua', Milk],
  ['tra', Leaf],
  ['giay-khan-giay', Scroll],
  ['ve-sinh-nha-cua', SprayCan],
  ['cham-soc-ca-nhan', ShowerHead],
  ['gao-gia-vi', Wheat],
  ['trai-cay-tuoi', TreePalm],
  ['hoa-cay-canh', Flower2],
])

/** The category's tint and icon color, or a neutral look for a category the store has no style for. */
export function categoryLook(slug: string): { tint: string; iconColor: string } {
  return CATEGORY_LOOKS.get(slug) ?? NEUTRAL_LOOK
}

/** The subcategory's icon, or a generic one for a subcategory the store has no icon for. */
export function subcategoryIcon(slug: string | undefined): LucideIcon {
  return SUBCATEGORY_ICONS.get(slug ?? '') ?? Package
}

export function dealProducts(catalog: Catalog): Product[] {
  return catalog.products.filter((p) => p.packs.some((pack) => pack.wasPrice))
}

export function getProductBySlug(catalog: Catalog, slug: string): Product | undefined {
  return catalog.products.find((p) => p.slug === slug)
}

export function getCategoryBySlug(catalog: Catalog, slug: string): Category | undefined {
  return catalog.categories.find((c) => c.slug === slug)
}

export function productsInCategory(catalog: Catalog, categorySlug: string): Product[] {
  return catalog.products.filter((p) => p.categorySlug === categorySlug)
}

/** The links to every category, then to the deals while there are any. */
export function navLinks(catalog: Catalog) {
  const deals = dealProducts(catalog).length
  const categories = [
    ...catalog.categories.map((c) => ({
      to: `/c/${c.slug}`,
      label: c.name,
      icon: subcategoryIcon(c.subcategories[0]?.slug),
      ...categoryLook(c.slug),
      count: productsInCategory(catalog, c.slug).length,
    })),
  ]
  if (deals === 0) return categories
  return [...categories, { to: '/deals', label: 'Ưu đãi', icon: BadgePercent, tint: 'border border-line bg-surface', iconColor: 'text-sea', count: deals }]
}

/** The rest of the subcategory first, then the rest of the category. */
export function similarProducts(catalog: Catalog, product: Product): Product[] {
  const others = productsInCategory(catalog, product.categorySlug).filter((p) => p.id !== product.id)
  return [
    ...others.filter((p) => p.subcategorySlug === product.subcategorySlug),
    ...others.filter((p) => p.subcategorySlug !== product.subcategorySlug),
  ]
}
