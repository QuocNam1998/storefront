import { act, renderHook, waitFor } from '@testing-library/react'
import type { ReactNode } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { CartProvider } from '@/store/cart'
import { useCart } from '@/store/cart-context'
import { changeCart, closeStore, loadCart, resetCartServer } from '@/test/cart-server'
import { testProduct } from '@/test/catalog'

vi.mock('@/lib/actions', () => import('@/test/cart-server'))
beforeEach(() => resetCartServer())

const wrapper = ({ children }: { children: ReactNode }) => <CartProvider>{children}</CartProvider>

/** The cart once the server has sent it. */
async function renderCart() {
  const view = renderHook(() => useCart(), { wrapper })
  await waitFor(() => expect(view.result.current.loaded).toBe(true))
  return view
}

const water = testProduct('nuoc-suoi-tinh-khiet')
const [bottle, sixPack] = water.packs

describe('cart', () => {
  it('adds the same pack to one line and sends the server its new quantity', async () => {
    const { result } = await renderCart()
    await act(async () => result.current.add(water, bottle, 1))
    await act(async () => result.current.add(water, bottle, 2))
    expect(result.current.lines).toHaveLength(1)
    expect(result.current.lines[0].qty).toBe(3)
    expect(changeCart).toHaveBeenLastCalledWith(bottle.id, 3)
  })

  it('keeps a different pack of the same product on its own line', async () => {
    const { result } = await renderCart()
    await act(async () => result.current.add(water, bottle, 1))
    await act(async () => result.current.add(water, sixPack, 1))
    expect(result.current.lines.map((l) => l.pack.label)).toEqual(['Chai 500 ml', 'Lốc 6 chai'])
  })

  it('takes more than 99 of a pack when the store has them (type-quantity R11)', async () => {
    const { result } = await renderCart()
    await act(async () => result.current.add(water, { ...bottle, stock: 500 }, 98))
    await act(async () => result.current.add(water, { ...bottle, stock: 500 }, 52))
    expect(changeCart).toHaveBeenLastCalledWith(bottle.id, 150)
    expect(result.current.lines[0].qty).toBe(150)
  })

  it('never asks for more than the pack has left (R6)', async () => {
    const { result } = await renderCart()
    await act(async () => result.current.add(water, { ...bottle, stock: 5 }, 4))
    await act(async () => result.current.add(water, { ...bottle, stock: 5 }, 3))
    expect(changeCart).toHaveBeenLastCalledWith(bottle.id, 5)
  })

  it('gives the quantity of a pack, or 0 when it is not in the cart', async () => {
    resetCartServer({ [bottle.id]: 4 })
    const { result } = await renderCart()
    expect(result.current.getQty(bottle.id)).toBe(4)
    expect(result.current.getQty(sixPack.id)).toBe(0)
  })

  it('shows nothing as loaded until the server has sent the cart (nextjs-migration R7)', async () => {
    resetCartServer({ [bottle.id]: 2 })
    const seen: { loaded: boolean; count: number }[] = []
    renderHook(
      () => {
        const cart = useCart()
        seen.push({ loaded: cart.loaded, count: cart.count })
        return cart
      },
      { wrapper },
    )
    await waitFor(() => expect(seen.at(-1)).toEqual({ loaded: true, count: 2 }))
    expect(seen[0]).toEqual({ loaded: false, count: 0 })
  })

  it('shows a change at once, and goes back with a notice when the server can’t save it (R16)', async () => {
    const { result } = await renderCart()
    let fail: (error: Error) => void = () => {}
    changeCart.mockImplementationOnce(() => new Promise((_, reject) => (fail = reject)))
    act(() => result.current.add(water, bottle, 1))
    expect(result.current.count).toBe(1)
    expect(result.current.notice).toBe(false)

    await act(async () => fail(new Error('The server is down')))
    expect(result.current.count).toBe(0)
    expect(result.current.notice).toBe(true)
  })

  it('takes the notice away on its own after 5 seconds', async () => {
    const { result } = await renderCart()
    vi.useFakeTimers()
    try {
      changeCart.mockRejectedValueOnce(new Error('The server is down'))
      await act(async () => result.current.add(water, bottle, 1))
      expect(result.current.notice).toBe(true)
      act(() => vi.advanceTimersByTime(5000))
      expect(result.current.notice).toBe(false)
    } finally {
      vi.useRealTimers()
    }
  })

  it('moves a cart saved by the previous version to the server once, then removes it from the browser (R9)', async () => {
    const old = [{ key: 'p09|chai-500ml', productId: 'p09', packId: 'chai-500ml', qty: 3 }]
    localStorage.setItem('thy-store.cart', JSON.stringify(old))
    const first = await renderCart()
    expect(loadCart).toHaveBeenCalledWith(old)
    expect(localStorage.getItem('thy-store.cart')).toBeNull()
    first.unmount()

    await renderCart()
    expect(loadCart).toHaveBeenLastCalledWith(undefined)
  })

  it('keeps a cart saved by the previous version in the browser while the store is closed (implement-admin-feature R40)', async () => {
    const old = [{ key: 'p09|chai-500ml', productId: 'p09', packId: 'chai-500ml', qty: 3 }]
    localStorage.setItem('thy-store.cart', JSON.stringify(old))
    closeStore()
    await renderCart()
    expect(loadCart).toHaveBeenCalledWith(old)
    expect(localStorage.getItem('thy-store.cart')).toBe(JSON.stringify(old))
  })

  it('never reads a cart saved by the old coffee store', async () => {
    localStorage.setItem('second-crack.cart', JSON.stringify([{ key: 'c-guji|250g|', productId: 'c-guji', sizeId: '250g', qty: 1 }]))
    await renderCart()
    expect(loadCart).toHaveBeenCalledWith(undefined)
  })
})

describe('a closed store (implement-admin-feature R40)', () => {
  it('keeps the cart the server last confirmed, and notes the address from before the change was sent', async () => {
    resetCartServer({ [bottle.id]: 2 })
    window.history.pushState(null, '', '/p/nuoc-suoi-tinh-khiet?from=tile')
    const { result } = await renderCart()
    expect(result.current.closedAt).toBeNull()
    closeStore()
    let answer: (value: 'closed') => void = () => {}
    changeCart.mockImplementationOnce(() => new Promise((resolve) => (answer = resolve)))
    act(() => result.current.add(water, sixPack, 1))
    // Mua ngay moves on to checkout while the change is still being sent.
    window.history.pushState(null, '', '/checkout')
    await act(async () => answer('closed'))
    expect(result.current.closedAt).toBe('/p/nuoc-suoi-tinh-khiet?from=tile')
    expect(result.current.lines.map((l) => [l.pack.label, l.qty])).toEqual([['Chai 500 ml', 2]])
    expect(result.current.notice).toBe(false)
  })

  it('notes the address checkout gives when the store refuses an order', async () => {
    const { result } = await renderCart()
    act(() => result.current.storeClosed('/checkout'))
    expect(result.current.closedAt).toBe('/checkout')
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
