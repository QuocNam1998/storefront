import { act, renderHook } from '@testing-library/react'
import type { ReactNode } from 'react'
import { describe, expect, it } from 'vitest'
import { CartProvider, useCart } from '@/store/cart'
import { catalog } from '@/test/catalog'

const wrapper = ({ children }: { children: ReactNode }) => <CartProvider catalog={Promise.resolve(catalog)}>{children}</CartProvider>

/** The cart once it has read the catalog and the saved cart. */
async function renderCart() {
  const view = renderHook(() => useCart(), { wrapper })
  await act(() => Promise.resolve())
  return view
}

// Chai 500 ml and Lốc 6 chai of Nước suối tinh khiết.
const BOTTLE = 11
const SIX_PACK = 12
const bottle = { packId: BOTTLE } as const

describe('cart', () => {
  it('adds the same product and pack to one line', async () => {
    const { result } = await renderCart()
    act(() => result.current.add({ ...bottle, qty: 1 }))
    act(() => result.current.add({ ...bottle, qty: 2 }))
    expect(result.current.lines).toHaveLength(1)
    expect(result.current.lines[0].qty).toBe(3)
  })

  it('keeps a different pack of the same product on its own line', async () => {
    const { result } = await renderCart()
    act(() => result.current.add({ ...bottle, qty: 1 }))
    act(() => result.current.add({ packId: SIX_PACK, qty: 1 }))
    expect(result.current.lines.map((l) => l.pack.label)).toEqual(['Chai 500 ml', 'Lốc 6 chai'])
  })

  it('never lets a line go above 99', async () => {
    const { result } = await renderCart()
    act(() => result.current.add({ ...bottle, qty: 98 }))
    act(() => result.current.add({ ...bottle, qty: 5 }))
    expect(result.current.lines[0].qty).toBe(99)
  })

  it('gives the quantity of a product and pack, or 0 when it is not in the cart', async () => {
    const { result } = await renderCart()
    act(() => result.current.add({ ...bottle, qty: 4 }))
    expect(result.current.getQty(BOTTLE)).toBe(4)
    expect(result.current.getQty(SIX_PACK)).toBe(0)
  })

  it('is still there after the page reloads', async () => {
    const first = await renderCart()
    act(() => first.result.current.add({ ...bottle, qty: 2 }))
    first.unmount()

    const { result } = await renderCart()
    expect(result.current.lines).toHaveLength(1)
    expect(result.current.lines[0]).toMatchObject({ packId: BOTTLE, qty: 2 })
  })

  it('drops saved items that are no longer in the catalog', async () => {
    localStorage.setItem(
      'thy-store.cart',
      JSON.stringify([
        { key: '11', packId: 11, qty: 1 },
        { key: '999', packId: 999, qty: 1 },
        { key: 'p09|chai-500ml', productId: 'p09', packId: 'chai-500ml', qty: 1 },
      ]),
    )
    const { result } = await renderCart()
    expect(result.current.lines.map((l) => l.key)).toEqual(['11'])
    const saved = JSON.parse(localStorage.getItem('thy-store.cart') ?? '[]') as { key: string }[]
    expect(saved.map((i) => i.key)).toEqual(['11'])
  })

  it('reads the saved cart only after the first render, and never saves over it before then', async () => {
    const saved = JSON.stringify([{ key: '11', packId: 11, qty: 2 }])
    localStorage.setItem('thy-store.cart', saved)
    const seen: { loaded: boolean; count: number }[] = []
    renderHook(
      () => {
        const cart = useCart()
        seen.push({ loaded: cart.loaded, count: cart.count })
        return cart
      },
      { wrapper },
    )
    await act(() => Promise.resolve())
    expect(seen[0]).toEqual({ loaded: false, count: 0 })
    expect(seen.at(-1)).toEqual({ loaded: true, count: 2 })
    expect(localStorage.getItem('thy-store.cart')).toBe(saved)
  })

  it('ignores a cart saved by the old coffee store', async () => {
    localStorage.setItem(
      'second-crack.cart',
      JSON.stringify([{ key: 'c-guji|250g|', productId: 'c-guji', sizeId: '250g', qty: 1 }]),
    )
    const { result } = await renderCart()
    expect(result.current.lines).toEqual([])
  })
})

// These two run in order: the second proves the first one's saved data didn't carry over.
describe('test isolation', () => {
  it('can save data in the browser', () => {
    localStorage.setItem('leftover', 'from the previous test')
    expect(localStorage.length).toBe(1)
  })

  it('starts the next test with nothing saved', () => {
    expect(localStorage.length).toBe(0)
  })
})
