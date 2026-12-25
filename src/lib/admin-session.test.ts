// @vitest-environment node
import { afterEach, describe, expect, it, vi } from 'vitest'
import { TEST_ADMIN_PASSWORD } from '../../db/db.mjs'
import { isPassword, isValidSession, newSession, SESSION_S } from '@/lib/admin-session'

afterEach(() => vi.unstubAllEnvs())

const ISSUED = Date.UTC(2026, 11, 14, 2, 5)

describe('the admin cookie (implement-admin-feature R2)', () => {
  it('is valid until 7 days after it was issued, and not a second later', () => {
    const cookie = newSession(ISSUED)
    expect(isValidSession(cookie, ISSUED)).toBe(true)
    expect(isValidSession(cookie, ISSUED + SESSION_S * 1000 - 1000)).toBe(true)
    expect(isValidSession(cookie, ISSUED + SESSION_S * 1000 + 1000)).toBe(false)
  })

  it('is refused with an altered signature or time, or with none', () => {
    const cookie = newSession(ISSUED)
    const [issued, signature] = cookie.split('.')
    const altered = `${signature.slice(0, -1)}${signature.endsWith('A') ? 'B' : 'A'}`
    expect(isValidSession(`${issued}.${altered}`, ISSUED)).toBe(false)
    expect(isValidSession(`${Number(issued) + 1}.${signature}`, ISSUED)).toBe(false)
    expect(isValidSession(issued, ISSUED)).toBe(false)
    expect(isValidSession(undefined, ISSUED)).toBe(false)
  })

  it('is refused once the password changes, so a new password signs every browser out', () => {
    const cookie = newSession(ISSUED)
    vi.stubEnv('ADMIN_PASSWORD', 'mot-mat-khau-moi')
    expect(isValidSession(cookie, ISSUED)).toBe(false)
  })

  it('is never valid, and no password is right, while the host has no password set', () => {
    const cookie = newSession(ISSUED)
    vi.stubEnv('ADMIN_PASSWORD', '')
    expect(isValidSession(cookie, ISSUED)).toBe(false)
    expect(isValidSession(newSession(ISSUED), ISSUED)).toBe(false)
    expect(isPassword('')).toBe(false)
    expect(isPassword(TEST_ADMIN_PASSWORD)).toBe(false)
  })
})

describe('isPassword (implement-admin-feature R2)', () => {
  it('takes only the host’s password, exactly', () => {
    expect(isPassword(TEST_ADMIN_PASSWORD)).toBe(true)
    expect(isPassword(`${TEST_ADMIN_PASSWORD} `)).toBe(false)
    expect(isPassword(TEST_ADMIN_PASSWORD.toUpperCase())).toBe(false)
    expect(isPassword('')).toBe(false)
  })
})
