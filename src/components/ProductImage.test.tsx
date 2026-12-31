import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { ProductImage } from '@/components/ProductImage'
import { TRUSTED_IMAGE_HOSTS } from '@/lib/store'
import { testProduct } from '@/test/catalog'

const chips = testProduct('khoai-tay-chien-vi-tao-bien')

describe('ProductImage', () => {
  it('shows a square in the category color with the subcategory icon until there is a photo', () => {
    const { container } = render(<ProductImage product={chips} />)
    const placeholder = container.firstElementChild
    expect(placeholder).toHaveProperty('className', expect.stringContaining('bg-tint-snacks'))
    expect(placeholder?.querySelector('svg.lucide-popcorn')).not.toBeNull()
    expect(screen.queryByRole('img')).toBeNull()
  })

  it('shows the photo instead, named after the product, once one is set', () => {
    render(<ProductImage product={{ ...chips, image: '/photos/khoai-tay.jpg' }} />)
    const photo = screen.getByRole('img', { name: 'Khoai tây chiên vị tảo biển' })
    expect(photo.getAttribute('src')).toBe('/photos/khoai-tay.jpg')
  })

  it('shows a photo on another host only once that host is on the trusted list', () => {
    const product = { ...chips, image: 'https://anh.example.com/khoai-tay.jpg' }
    const { unmount } = render(<ProductImage product={product} />)
    expect(screen.queryByRole('img')).toBeNull()
    unmount()

    TRUSTED_IMAGE_HOSTS.push('anh.example.com')
    try {
      render(<ProductImage product={product} />)
      expect(screen.getByRole('img').getAttribute('src')).toBe('https://anh.example.com/khoai-tay.jpg')
    } finally {
      TRUSTED_IMAGE_HOSTS.pop()
    }
  })

  it('shows a photo just chosen on this page', () => {
    render(<ProductImage product={{ ...chips, image: 'blob:http://localhost:5173/1' }} />)
    expect(screen.getByRole('img').getAttribute('src')).toBe('blob:http://localhost:5173/1')
  })

  it('never trusts an address that only looks like a path on this site', () => {
    render(<ProductImage product={{ ...chips, image: '//anh.example.com/khoai-tay.jpg' }} />)
    expect(screen.queryByRole('img')).toBeNull()
  })

  it('swaps in the placeholder when the photo fails to load', () => {
    const { container } = render(<ProductImage product={{ ...chips, image: '/photos/khoai-tay.jpg' }} />)
    fireEvent.error(screen.getByRole('img'))
    expect(screen.queryByRole('img')).toBeNull()
    expect(container.firstElementChild).toHaveProperty('className', expect.stringContaining('bg-tint-snacks'))
  })
})
