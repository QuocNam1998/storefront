'use client'

import { createContext, startTransition, useCallback, useContext, useEffect, useMemo, useOptimistic, useState, type ReactNode } from 'react'
import type { Pack } from '@/data/catalog'
import { changeCart, loadCart } from '@/lib/actions'
import type { CartLine, CartProduct } from '@/lib/carts'
import { lineLimit } from '@/lib/store'

// Where the store kept the cart and orders before they moved to the server. The cart is read once, moved, then removed
// (R9). The orders are only removed, never read (R13).
const OLD_CART_KEY = 'thy-store.cart'
const OLD_ORDERS_KEY = 'thy-store.orders'
// How long the "couldn't update" message stays (R16).
const NOTICE_MS = 5000

interface CartContextValue {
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

const CartContext = createContext<CartContextValue | null>(null)

interface Change {
  product: CartProduct
  pack: Pack
  qty: number
}

function withChange(lines: CartLine[], { product, pack, qty }: Change): CartLine[] {
  if (qty <= 0) return lines.filter((l) => l.packId !== pack.id)
  const line = { packId: pack.id, qty, product, pack, lineTotal: pack.price * qty }
  if (!lines.some((l) => l.packId === pack.id)) return [...lines, line]
  return lines.map((l) => (l.packId === pack.id ? line : l))
}

/** Where the shopper is now. Taken before a change is sent, so a move made meanwhile (Mua ngay) doesn't change it. */
export const currentAddress = () => window.location.pathname + window.location.search

/** The cart the previous version of the store saved in this browser, if there is one. Its orders are dropped. */
function readOldCart(): unknown {
  try {
    localStorage.removeItem(OLD_ORDERS_KEY)
    const raw = localStorage.getItem(OLD_CART_KEY)
    return raw ? JSON.parse(raw) : undefined
  } catch {
    return undefined
  }
}

export function CartProvider({ children }: { children: ReactNode }) {
  const [saved, setSaved] = useState<CartLine[]>([])
  const [loaded, setLoaded] = useState(false)
  const [lines, show] = useOptimistic(saved, withChange)
  const [isOpen, setOpen] = useState(false)
  const [notice, setNotice] = useState(false)
  const [closedAt, setClosedAt] = useState<string | null>(null)

  // The server-rendered page never depends on the shopper, so the cart loads once the page has started up.
  useEffect(() => {
    const oldCart = readOldCart()
    void loadCart(oldCart).then(({ lines: fresh, open }) => {
      // Removed only once the server holds it, so a failed load never loses the old cart. A closed store doesn't take it
      // yet, so it stays in the browser until the store is open (implement-admin-feature R40).
      if (oldCart !== undefined && open) localStorage.removeItem(OLD_CART_KEY)
      setSaved(fresh)
      setLoaded(true)
    })
  }, [])

  useEffect(() => {
    if (!notice) return
    const timer = setTimeout(() => setNotice(false), NOTICE_MS)
    return () => clearTimeout(timer)
  }, [notice])

  // Shows the change at once. If the server can't save it, or the store is closed, the cart goes back to what the server
  // last confirmed.
  const change = useCallback(
    (product: CartProduct, pack: Pack, qty: number) => {
      const next = Math.min(lineLimit(pack.stock), Math.max(0, qty))
      const from = currentAddress()
      startTransition(async () => {
        show({ product, pack, qty: next })
        try {
          const fresh = await changeCart(pack.id, next)
          startTransition(() => (fresh === 'closed' ? setClosedAt(from) : setSaved(fresh)))
        } catch {
          setNotice(true)
        }
      })
    },
    [show],
  )

  const value = useMemo<CartContextValue>(() => {
    const line = (packId: number) => lines.find((l) => l.packId === packId)
    const setQty = (packId: number, qty: number) => {
      const found = line(packId)
      if (found) change(found.product, found.pack, qty)
    }
    return {
      loaded,
      lines,
      count: lines.reduce((n, l) => n + l.qty, 0),
      subtotal: lines.reduce((n, l) => n + l.lineTotal, 0),
      isOpen,
      setOpen,
      add: (product, pack, qty) => change(product, pack, (line(pack.id)?.qty ?? 0) + qty),
      getQty: (packId) => line(packId)?.qty ?? 0,
      setQty,
      remove: (packId) => setQty(packId, 0),
      replace: (fresh) => startTransition(() => setSaved(fresh)),
      notice,
      closedAt,
      storeClosed: setClosedAt,
    }
  }, [loaded, lines, isOpen, change, notice, closedAt])

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>
}

export function useCart() {
  const ctx = useContext(CartContext)
  if (!ctx) throw new Error('useCart must be used inside <CartProvider>')
  return ctx
}
