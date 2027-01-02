'use server'

import { cookies, headers } from 'next/headers'
import { redirect } from 'next/navigation'
import {
  CATEGORY_FIELDS,
  PACK_FIELDS,
  PRODUCT_FIELDS,
  type CategoryField,
  type PackField,
  type PackForm,
  type Photo,
  type ProductField,
  type SaveResult,
} from '@/lib/admin-forms'
import { ADMIN_COOKIE, isPassword, newSession, requireAdmin, SESSION_S } from '@/lib/admin-session'
import { deleteCategory, listCategories, orderCategories, saveCategory, type AdminCategory } from '@/lib/categories'
import { setStoreOpen } from '@/lib/db'
import { setOrderStatus, type Order } from '@/lib/orders'
import { orderPacks, savePack, saveProduct, setProductHidden, type AdminPack } from '@/lib/products'
import { clearTries, countTry } from '@/lib/sign-in-tries'
import { ORDER_STATUS, type OrderStatus } from '@/lib/store'

// Every action here but signIn calls requireAdmin() first (decision 0012).

/** The admin page that was asked for, or /admin for the sign-in page itself and for anything outside the admin pages (R1). */
function pageAfterSignIn(next: unknown): string {
  if (typeof next !== 'string' || !/^\/admin(\/|\?|$)/.test(next) || next.startsWith('/admin/sign-in')) return '/admin'
  return next
}

/**
 * Signs this browser in for 7 days and opens the page that was asked for. A wrong password signs nothing in (R2). After
 * too many wrong ones from the same IP, the password isn't checked at all (decision 0017).
 */
export async function signIn(password: unknown, next: unknown): Promise<'wrong' | 'blocked'> {
  const sent = await headers()
  // Sent to another page, which Next.js passes on as a request of its own, maybe with the server's IP. Our page never does this.
  if (sent.has('x-action-forwarded')) return 'blocked'
  // The browser's public IP. Vercel sets this header and drops any value the browser sent, so it can't be faked.
  const ip = sent.get('x-forwarded-for') ?? 'unknown'
  if (!(await countTry(ip))) return 'blocked'
  if (typeof password !== 'string' || !isPassword(password)) return 'wrong'
  await clearTries(ip)
  const jar = await cookies()
  jar.set(ADMIN_COOKIE, newSession(), { httpOnly: true, sameSite: 'lax', secure: process.env.NODE_ENV === 'production', maxAge: SESSION_S, path: '/admin' })
  redirect(pageAfterSignIn(next))
}

export async function signOut() {
  await requireAdmin()
  ;(await cookies()).delete({ name: ADMIN_COOKIE, path: '/admin' })
  redirect('/admin/sign-in')
}

/**
 * Sets the store to the state the control names, so a page showing a stale state changes nothing, and returns the
 * store's state as it now is (R37, R42).
 */
export async function changeStoreOpen(open: unknown): Promise<boolean> {
  await requireAdmin()
  if (typeof open !== 'boolean') throw new Error('Not a store state')
  return setStoreOpen(open)
}

const isStatus = (value: unknown): value is OrderStatus => typeof value === 'string' && Object.hasOwn(ORDER_STATUS, value)

/**
 * Moves the order on from the status its page showed. Comes back with the order as it now is, marked stale if another
 * tab changed it first, or null if there's no such order (R28, R29).
 */
export async function moveOrder(number: unknown, from: unknown, to: unknown): Promise<{ order: Order; stale: boolean } | null> {
  await requireAdmin()
  if (typeof number !== 'string' || !isStatus(from) || !isStatus(to)) throw new Error('Not an order move')
  return setOrderStatus(number, from, to)
}

const isId = (value: unknown): value is number => Number.isInteger(value) && Number(value) > 0
const isIdOrNew = (value: unknown): value is number | null => value === null || isId(value)

/** Whether a form sent from the browser has every one of these fields as text. */
function isForm<K extends string>(value: unknown, fields: readonly K[]): value is Record<K, string> {
  return typeof value === 'object' && value !== null && fields.every((f) => typeof (value as Record<string, unknown>)[f] === 'string')
}

const isPhoto = (value: unknown): value is Photo => value === 'keep' || value === 'remove' || value instanceof Blob

/** Adds a product (id null) or saves one with its photo, answering with each field's problem or the product's id (R7, R15). */
export async function saveProductForm(id: unknown, form: unknown, photo: unknown = 'keep'): Promise<SaveResult<ProductField>> {
  await requireAdmin()
  if (!isIdOrNew(id) || !isForm(form, PRODUCT_FIELDS) || !isPhoto(photo)) throw new Error('Not a product form')
  return saveProduct(id, form, photo)
}

/** Hides a product from the store or shows it again, and answers with whether it's now hidden (R17). */
export async function hideProduct(id: unknown, hidden: unknown): Promise<boolean> {
  await requireAdmin()
  if (!isId(id) || typeof hidden !== 'boolean') throw new Error('Not a product to hide')
  return setProductHidden(id, hidden)
}

const isPackForm = (value: unknown): value is PackForm =>
  isForm(value, PACK_FIELDS) && typeof (value as { forSale?: unknown }).forSale === 'boolean'

/** Adds a pack to a product (packId null) or saves one, answering with each field's problem or the pack's id (R10, R11, R15). */
export async function savePackForm(productId: unknown, packId: unknown, form: unknown): Promise<SaveResult<PackField>> {
  await requireAdmin()
  if (!isId(productId) || !isIdOrNew(packId) || !isPackForm(form)) throw new Error('Not a pack form')
  return savePack(productId, packId, form)
}

/** Puts a product's packs in this order and answers with them as they now are (R12). */
export async function movePack(productId: unknown, ids: unknown): Promise<AdminPack[]> {
  await requireAdmin()
  if (!isId(productId) || !Array.isArray(ids) || !ids.every(isId)) throw new Error('Not a pack order')
  return orderPacks(productId, ids)
}

/** Adds a store category or subcategory (id null) or saves one, answering with each field's problem or its id (R21, R22). */
export async function saveCategoryForm(id: unknown, isSubcategory: unknown, form: unknown): Promise<SaveResult<CategoryField>> {
  await requireAdmin()
  if (!isIdOrNew(id) || typeof isSubcategory !== 'boolean' || !isForm(form, CATEGORY_FIELDS)) throw new Error('Not a category form')
  return saveCategory(id, isSubcategory, form)
}

/** Puts the store categories, or one store category's subcategories, in this order, and answers with every category as it now is (R21). */
export async function moveCategory(ids: unknown): Promise<AdminCategory[]> {
  await requireAdmin()
  if (!Array.isArray(ids) || !ids.every(isId)) throw new Error('Not a category order')
  return orderCategories(ids)
}

/** Deletes an empty category, and answers whether it did, with every category as it now is (R23). */
export async function removeCategory(id: unknown): Promise<{ deleted: boolean; categories: AdminCategory[] }> {
  await requireAdmin()
  if (!isId(id)) throw new Error('Not a category')
  const deleted = await deleteCategory(id)
  return { deleted, categories: await listCategories() }
}
