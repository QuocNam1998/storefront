'use client'

import { createElement, useState } from 'react'
import { categoryLook, subcategoryIcon, type Product } from '@/data/catalog'
import { TRUSTED_IMAGE_HOSTS } from '@/lib/store'
import { cn } from '@/lib/utils'

/** What a picture needs of its product, so a cart line can show one without the whole product. */
type Pictured = Pick<Product, 'name' | 'image' | 'categorySlug' | 'subcategorySlug'>

function isTrusted(address: string): boolean {
  // A path on this site, but not "//host/…", which is another host.
  if (address.startsWith('/') && !address.startsWith('//')) return true
  // A photo just chosen on this page, before it's saved.
  if (address.startsWith('blob:')) return true
  try {
    return TRUSTED_IMAGE_HOSTS.includes(new URL(address).host)
  } catch {
    return false
  }
}

function Placeholder({ product }: { product: Pictured }) {
  const { tint, iconColor } = categoryLook(product.categorySlug)
  // The name is always written next to the image, so the placeholder adds nothing for screen readers.
  return (
    <div aria-hidden="true" className={cn('grid aspect-square w-full place-items-center rounded-xl', tint)}>
      {createElement(subcategoryIcon(product.subcategorySlug), { className: cn('size-1/3', iconColor), strokeWidth: 1.5 })}
    </div>
  )
}

/** The product's photo, or a square in its category's color with its subcategory's icon when it has none or it won't load. */
export function ProductImage({ product }: { product: Pictured }) {
  const [failed, setFailed] = useState<string | null>(null)
  const image = product.image
  if (!image || !isTrusted(image) || failed === image) return <Placeholder product={product} />
  return (
    <img
      src={image}
      alt={product.name}
      onError={() => setFailed(image)}
      // An image that failed before the page started up did so before anyone was listening, so check it on arrival.
      ref={(img) => {
        if (img?.complete && img.naturalWidth === 0) setFailed(image)
      }}
      className="aspect-square w-full rounded-xl object-cover"
    />
  )
}
