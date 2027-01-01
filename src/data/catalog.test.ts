import { describe, expect, it } from 'vitest'
import {
  categoryLook,
  dealProducts,
  getCategoryBySlug,
  getProductBySlug,
  navLinks,
  productsInCategory,
  similarProducts,
  subcategoryIcon,
} from '@/data/catalog'
import { catalog, testProduct } from '@/test/catalog'

describe('catalog lookups', () => {
  it('lists exactly the products with a pack on a deal', () => {
    expect(dealProducts(catalog).map((p) => p.name)).toEqual(['Hạt điều rang muối', 'Nước suối tinh khiết'])
  })

  it('finds a category by its slug and lists its products', () => {
    expect(getCategoryBySlug(catalog, 'nuoc-uong')?.name).toBe('Nước uống')
    expect(productsInCategory(catalog, 'nuoc-uong').map((p) => p.name)).toEqual([
      'Nước suối tinh khiết',
      'Nước khoáng thiên nhiên',
      'Nước dừa đóng hộp',
    ])
    expect(getCategoryBySlug(catalog, 'ca-phe')).toBeUndefined()
  })

  it('finds a product by its slug', () => {
    expect(getProductBySlug(catalog, 'banh-quy-bo')?.name).toBe('Bánh quy bơ')
    expect(getProductBySlug(catalog, 'khong-co')).toBeUndefined()
  })

  it('lists similar products from the same subcategory first, then the same category', () => {
    const water = testProduct('nuoc-suoi-tinh-khiet')
    expect(similarProducts(catalog, water).map((p) => p.name)).toEqual(['Nước khoáng thiên nhiên', 'Nước dừa đóng hộp'])
  })
})

describe('navLinks', () => {
  it('links to the deals only while there are any (three-product-store R6)', () => {
    const noDeals = { ...catalog, products: [testProduct('banh-quy-bo')] }
    expect(navLinks(catalog).map((l) => l.to)).toEqual(['/c/do-an-vat', '/c/nuoc-uong', '/c/nhu-yeu-pham', '/deals'])
    expect(navLinks(noDeals).map((l) => l.to)).toEqual(['/c/do-an-vat', '/c/nuoc-uong', '/c/nhu-yeu-pham'])
  })
})

describe('the look of a category and subcategory', () => {
  it('keeps each known category color and subcategory icon, matched by slug (R24)', () => {
    expect(categoryLook('nuoc-uong')).toEqual({ tint: 'bg-tint-drinks', iconColor: 'text-icon-drinks' })
    expect(subcategoryIcon('nuoc-suoi').displayName).toBe('Droplet')
  })

  it('gives a slug the store has no style for a neutral color and a generic icon (R24)', () => {
    expect(categoryLook('do-dong-lanh')).toEqual({ tint: 'bg-mist', iconColor: 'text-ink-soft' })
    expect(subcategoryIcon('kem')).toBe(subcategoryIcon(undefined))
    expect(subcategoryIcon('kem')).not.toBe(subcategoryIcon('nuoc-suoi'))
  })
})
