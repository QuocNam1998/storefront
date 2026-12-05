import { vi } from 'vitest'
import type { CartLine } from '@/lib/carts'
import { catalog } from '@/test/catalog'

/**
 * Stands in for the server's cart in component tests: the quantity of each pack, kept in memory. Use it with
 * `vi.mock('@/lib/actions', () => import('@/test/cart-server'))`, and call `resetCartServer()` before each test.
 */
const saved = new Map<number, number>()

function lines(): CartLine[] {
  return catalog.products.flatMap((product) =>
    product.packs
      .filter((pack) => saved.has(pack.id))
      .map((pack) => {
        const qty = saved.get(pack.id) ?? 0
        return { packId: pack.id, qty, product, pack, lineTotal: pack.price * qty }
      }),
  )
}

export const loadCart = vi.fn(async (_oldCart?: unknown) => lines())

export const changeCart = vi.fn(async (packId: number, qty: number) => {
  if (qty > 0) saved.set(packId, qty)
  else saved.delete(packId)
  return lines()
})

export function resetCartServer(cart: Record<number, number> = {}) {
  saved.clear()
  for (const [packId, qty] of Object.entries(cart)) saved.set(Number(packId), qty)
  loadCart.mockClear()
  changeCart.mockClear()
}
