import { createHash, createHmac, timingSafeEqual } from 'node:crypto'
import { cookies } from 'next/headers'
import { redirect } from 'next/navigation'

// Signing in on the admin pages (decision 0012).

export const ADMIN_COOKIE = 'thy-admin'
export const SESSION_S = 7 * 24 * 60 * 60

function sign(issued: string, password: string): Buffer {
  return createHmac('sha256', password).update(issued).digest()
}

/** Compares without taking longer for a closer match, so the time it takes gives nothing away. */
function same(a: Buffer, b: Buffer): boolean {
  return a.length === b.length && timingSafeEqual(a, b)
}

/** Whether this is the host's admin password. With no password set on the host, nothing is (R2). */
export function isPassword(given: string): boolean {
  const password = process.env.ADMIN_PASSWORD
  if (!password) return false
  const digest = (text: string) => createHash('sha256').update(text).digest()
  return same(digest(given), digest(password))
}

/** A new cookie value: when it was issued and the password's signature of that time. */
export function newSession(now = Date.now()): string {
  const issued = String(now)
  return `${issued}.${sign(issued, process.env.ADMIN_PASSWORD ?? '').toString('base64url')}`
}

/** Whether a cookie value was signed with today's password less than 7 days ago. */
export function isValidSession(value: string | undefined, now = Date.now()): boolean {
  const password = process.env.ADMIN_PASSWORD
  const [issued = '', signature = ''] = value?.split('.') ?? []
  if (!password || !/^\d+$/.test(issued)) return false
  const age = now - Number(issued)
  if (age < 0 || age >= SESSION_S * 1000) return false
  return same(Buffer.from(signature, 'base64url'), sign(issued, password))
}

/**
 * The guard, first in every admin page and action: a browser that isn't signed in goes to the sign-in page before
 * anything is read or written (R4).
 */
export async function requireAdmin() {
  if (!isValidSession((await cookies()).get(ADMIN_COOKIE)?.value)) redirect('/admin/sign-in')
}
