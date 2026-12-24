import { NextResponse, type NextRequest } from 'next/server'
import { ADMIN_COOKIE, isValidSession } from '@/lib/admin-session'

/**
 * Sends a browser that isn't signed in from an admin page to sign in, remembering the page so it opens after (R1).
 * Only a convenience: every admin page and action checks for itself (decision 0012).
 */
export function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl
  // A button's request to the server checks the sign-in itself, and answers in a way its page can follow to sign in.
  // Sent to the sign-in page from here, it would fail there and the page would only say it couldn't save.
  if (request.headers.has('next-action')) return NextResponse.next()
  if (pathname === '/admin/sign-in' || isValidSession(request.cookies.get(ADMIN_COOKIE)?.value)) return NextResponse.next()
  const signIn = new URL('/admin/sign-in', request.url)
  signIn.searchParams.set('next', pathname + search)
  return NextResponse.redirect(signIn)
}

export const config = { matcher: ['/admin', '/admin/:path*'] }
