'use client'

import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import type { Catalog, Pack, Product } from '@/data/catalog'

// A new key, so a cart saved by the old coffee store is never read.
const STORAGE_KEY = 'thy-store.cart'

export interface CartItem {
  key: string
  packId: number
  qty: number
}

export interface CartLine extends CartItem {
  product: Product
  pack: Pack
  lineTotal: number
}

interface CartContextValue {
  /** False until the saved cart has been read, which happens once the page has loaded in the browser. */
  loaded: boolean
  lines: CartLine[]
  count: number
  subtotal: number
  isOpen: boolean
  setOpen: (open: boolean) => void
  add: (item: Omit<CartItem, 'key'>) => void
  getQty: (packId: number) => number
  setQty: (key: string, qty: number) => void
  remove: (key: string) => void
  clear: () => void
}

const CartContext = createContext<CartContextValue | null>(null)

export const MAX_QTY = 99

export function itemKey(packId: number) {
  return String(packId)
}

function findPack(catalog: Catalog, packId: number) {
  const product = catalog.products.find((p) => p.packs.some((pack) => pack.id === packId))
  const pack = product?.packs.find((p) => p.id === packId)
  return product && pack ? { product, pack } : undefined
}

function load(catalog: Catalog): CartItem[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return []
    const parsed = JSON.parse(raw) as CartItem[]
    // Drop anything that no longer matches the catalog.
    return parsed.filter((i) => findPack(catalog, i.packId) && i.qty > 0)
  } catch {
    return []
  }
}

/** Takes the catalog still loading. The cart stays not loaded until the catalog arrives, and if it can't be read. */
export function CartProvider({ catalog, children }: { catalog: Promise<Catalog | null>; children: ReactNode }) {
  const [items, setItems] = useState<CartItem[]>([])
  const [known, setKnown] = useState<Catalog | null>(null)
  const [loaded, setLoaded] = useState(false)
  const [isOpen, setOpen] = useState(false)

  // Read the saved cart only once the page has loaded. The server has no saved cart, so reading it during the
  // first render would make the page differ from the one the server sent.
  useEffect(() => {
    void catalog.then((loadedCatalog) => {
      if (!loadedCatalog) return
      setKnown(loadedCatalog)
      setItems(load(loadedCatalog))
      setLoaded(true)
    })
  }, [catalog])

  useEffect(() => {
    // Saving before the saved cart is read would replace it with an empty one.
    if (!loaded) return
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(items))
    } catch {
      // Storage can be unavailable (private mode); the cart still works for this visit.
    }
  }, [items, loaded])

  const add = useCallback((item: Omit<CartItem, 'key'>) => {
    const key = itemKey(item.packId)
    setItems((prev) => {
      const existing = prev.find((i) => i.key === key)
      if (existing) {
        return prev.map((i) => (i.key === key ? { ...i, qty: Math.min(MAX_QTY, i.qty + item.qty) } : i))
      }
      return [...prev, { ...item, key, qty: Math.min(MAX_QTY, item.qty) }]
    })
  }, [])

  const setQty = useCallback((key: string, qty: number) => {
    setItems((prev) =>
      qty <= 0 ? prev.filter((i) => i.key !== key) : prev.map((i) => (i.key === key ? { ...i, qty: Math.min(MAX_QTY, qty) } : i)),
    )
  }, [])

  const remove = useCallback((key: string) => setItems((prev) => prev.filter((i) => i.key !== key)), [])
  const clear = useCallback(() => setItems([]), [])

  const value = useMemo<CartContextValue>(() => {
    const lines: CartLine[] = items.flatMap((i) => {
      const found = known && findPack(known, i.packId)
      if (!found) return []
      return [{ ...i, ...found, lineTotal: found.pack.price * i.qty }]
    })
    return {
      loaded,
      lines,
      count: lines.reduce((n, l) => n + l.qty, 0),
      subtotal: lines.reduce((n, l) => n + l.lineTotal, 0),
      isOpen,
      setOpen,
      add,
      getQty: (packId) => items.find((i) => i.key === itemKey(packId))?.qty ?? 0,
      setQty,
      remove,
      clear,
    }
  }, [known, loaded, items, isOpen, add, setQty, remove, clear])

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>
}

export function useCart() {
  const ctx = useContext(CartContext)
  if (!ctx) throw new Error('useCart must be used inside <CartProvider>')
  return ctx
}
