'use client'

import { createContext, useContext } from 'react'
import type { Pack } from '@/data/catalog'
import type { CartLine, CartProduct } from '@/lib/carts'

export interface CartContextValue {
  /** False until the server has sent the cart, which happens once the page has loaded in the browser. */
  loaded: boolean
  lines: CartLine[]
  count: number
  subtotal: number
  isOpen: boolean
  setOpen: (open: boolean) => void
  add: (product: CartProduct, pack: Pack, qty: number) => void
  getQty: (packId: number) => number
  setQty: (packId: number, qty: number) => void
  remove: (packId: number) => void
  /** Puts in the cart the server sent back from checkout: empty once an order is placed, or with fresh prices. */
  replace: (lines: CartLine[]) => void
  /** True for a few seconds after the server couldn't save a change. */
  notice: boolean
  /** The address the shopper was on when the closed store refused a change or an order, or null (implement-admin-feature R40). */
  closedAt: string | null
  storeClosed: (from: string) => void
}

export const CartContext = createContext<CartContextValue | null>(null)

export function useCart() {
  const ctx = useContext(CartContext)
  if (!ctx) throw new Error('useCart must be used inside <CartProvider>')
  return ctx
}
