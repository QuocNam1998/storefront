import { act, fireEvent, render, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ProductTile } from '@/components/ProductTile'
import type { Product } from '@/data/catalog'
import { CartProvider } from '@/store/cart'
import { useCart } from '@/store/cart-context'
import { resetCartServer } from '@/test/cart-server'
import { testProduct } from '@/test/catalog'

vi.mock('@/lib/actions', () => import('@/test/cart-server'))
beforeEach(() => resetCartServer())

function CartCount() {
  return <output aria-label="Số món trong giỏ">{useCart().count}</output>
}

/** Renders the tile inside a cart that has finished loading. */
async function renderTile(product: Product) {
  const view = render(
    <CartProvider>
      <ProductTile product={product} />
      <CartCount />
    </CartProvider>,
  )
  await act(() => Promise.resolve())
  return view
}

const count = () => screen.getByRole('status', { name: 'Số món trong giỏ' }).textContent

describe('ProductTile', () => {
  it('shows the first pack with its price and unit price', async () => {
    await renderTile(testProduct('nuoc-suoi-tinh-khiet'))
    expect(screen.getByRole('heading', { name: 'Nước suối tinh khiết' })).toBeTruthy()
    expect(screen.getByText('Chai 500 ml', { selector: 'p' })).toBeTruthy()
    expect(screen.getByText('5.000 ₫')).toBeTruthy()
    expect(screen.getByText('10.000 ₫/L')).toBeTruthy()
  })

  it('shows a deal as a discount badge and the old price struck through', async () => {
    const { container } = await renderTile(testProduct('hat-dieu-rang-muoi'))
    expect(screen.getByText('-15%')).toBeTruthy()
    expect(screen.getByText('115.000 ₫')).toBeTruthy()
    expect(container.querySelector('s')?.textContent).toMatch(/135\.000\s₫$/)
  })

  it('has no badge or old price when the first pack is not on a deal', async () => {
    const { container } = await renderTile(testProduct('banh-quy-bo'))
    expect(screen.queryByText(/^-\d+%$/)).toBeNull()
    expect(container.querySelector('s')).toBeNull()
  })

  it('labels the add button with the product, and reads Thêm vào giỏ', async () => {
    await renderTile(testProduct('banh-quy-bo'))
    const add = screen.getByRole('button', { name: 'Thêm Bánh quy bơ vào giỏ' })
    expect(add.textContent).toBe('Thêm vào giỏ')
  })

  it('shows the stock state of its first pack, even when another pack is in stock (R5)', async () => {
    const water = testProduct('nuoc-suoi-tinh-khiet')
    const [first, ...rest] = water.packs
    await renderTile({ ...water, packs: [{ ...first, stock: 0 }, ...rest] })
    expect(screen.getByText('Hết hàng')).toBeTruthy()
    expect(screen.getByRole('button', { name: /^Thêm/ })).toHaveProperty('disabled', true)
  })

  it('says when a product is low on stock and still lets it be added', async () => {
    await renderTile(testProduct('nuoc-dua-dong-hop'))
    expect(screen.getByText('Sắp hết hàng')).toBeTruthy()
    expect(screen.getByRole('button', { name: /^Thêm/ })).toHaveProperty('disabled', false)
  })

  it('has no enabled add control when a product is out of stock', async () => {
    await renderTile(testProduct('dau-goi'))
    expect(screen.getByText('Hết hàng')).toBeTruthy()
    expect(screen.getAllByRole('button').every((b) => (b as HTMLButtonElement).disabled)).toBe(true)
  })

  it('stops at what the first pack has left and says so (R6)', async () => {
    const water = testProduct('nuoc-suoi-tinh-khiet')
    const [first, ...rest] = water.packs
    await renderTile({ ...water, packs: [{ ...first, stock: 2 }, ...rest] })
    expect(screen.queryByText('Đã đạt số lượng còn trong kho')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: /^Thêm/ }))
    fireEvent.click(screen.getByRole('button', { name: 'Tăng số lượng' }))
    expect(count()).toBe('2')
    expect(screen.getByRole('button', { name: 'Tăng số lượng' }).getAttribute('aria-disabled')).toBe('true')
    expect(screen.getByText('Đã đạt số lượng còn trong kho')).toBeTruthy()
  })

  it('turns Thêm into a quantity control, and back again at 0', async () => {
    await renderTile(testProduct('banh-quy-bo'))
    fireEvent.click(screen.getByRole('button', { name: /^Thêm/ }))
    expect(count()).toBe('1')
    const stepper = screen.getByRole('group', { name: 'Số lượng Bánh quy bơ' })
    expect(stepper.textContent).toBe('1 trong giỏ')
    expect(stepper.contains(document.activeElement)).toBe(true)

    fireEvent.click(screen.getByRole('button', { name: 'Tăng số lượng' }))
    fireEvent.click(screen.getByRole('button', { name: 'Tăng số lượng' }))
    expect(stepper.textContent).toBe('3 trong giỏ')

    for (let i = 0; i < 3; i++) fireEvent.click(screen.getByRole('button', { name: 'Giảm số lượng' }))
    expect(count()).toBe('0')
    expect(screen.queryByRole('group')).toBeNull()
    expect(document.activeElement).toBe(screen.getByRole('button', { name: /^Thêm/ }))
  })
  it('takes a typed quantity, and a typed 0 takes the product out and moves focus to Thêm (type-quantity R1, R6)', async () => {
    await renderTile(testProduct('banh-quy-bo'))
    fireEvent.click(screen.getByRole('button', { name: /^Thêm/ }))
    const field = screen.getByRole('textbox', { name: 'Số lượng Bánh quy bơ' })
    act(() => field.focus())
    fireEvent.change(field, { target: { value: '23' } })
    fireEvent.keyDown(field, { key: 'Enter' })
    expect(count()).toBe('23')
    expect(document.activeElement).toBe(field)

    fireEvent.change(field, { target: { value: '0' } })
    fireEvent.keyDown(field, { key: 'Enter' })
    expect(count()).toBe('0')
    expect(document.activeElement).toBe(screen.getByRole('button', { name: /^Thêm/ }))
  })

  it('leaves focus where the shopper went when they left a typed 0 for another control (type-quantity R6)', async () => {
    await renderTile(testProduct('banh-quy-bo'))
    fireEvent.click(screen.getByRole('button', { name: /^Thêm/ }))
    const field = screen.getByRole('textbox', { name: 'Số lượng Bánh quy bơ' })
    act(() => field.focus())
    fireEvent.change(field, { target: { value: '0' } })
    const link = screen.getByRole('link')
    act(() => link.focus())
    expect(count()).toBe('0')
    expect(document.activeElement).toBe(link)
  })
})
