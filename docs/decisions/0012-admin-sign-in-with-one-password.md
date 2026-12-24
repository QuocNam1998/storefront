# 0012. Admin sign-in with one password, kept in a signed cookie

- **Status:** accepted
- **Date:** 2026-12-23
- **Raised by:** implement-admin-feature

## Context

The admin pages need one shared password, kept in the host's settings and never in the code or the database (implement-admin-feature R2). Thy stays signed in on a browser for 7 days or until she signs out. Every admin read and change must be refused for a browser that isn't signed in, even when the request is sent straight to the server (R4). There are no accounts, and wrong guesses aren't limited for now. A later shopper-accounts feature will need to know how admin sign-in works, so the two don't collide.

Checked 2026-12-23 in `node_modules/next` 16.4.6: the file that runs before every request is now called `proxy` (`src/proxy.ts`), not `middleware` (`PROXY_FILENAME` in `next/dist/lib/constants.js`), and the build compiles it for the Node.js server only (`runDependingOnPageType` in `next/dist/build/entries.js`), so it can use `node:crypto`.

## Decision

- **The password is the `ADMIN_PASSWORD` setting** on the host (Vercel's settings for production and previews, `.env.local` for development, and the test configs for tests). When it's empty or missing, no password signs in.
- **Signing in sets one cookie, `thy-admin`.** Its value is the time it was issued and an HMAC-SHA256 of that time, keyed with the password. It's HTTP-only, `SameSite=Lax`, `Secure` in production, and kept 7 days. The server accepts it only if the signature matches, compared in constant time, and it was issued less than 7 days ago. Nothing is stored in the database.
- **Signing out deletes the cookie.** Changing the password on the host signs out every browser at once.
- **Two checks, for two jobs.**
  - `src/proxy.ts` sends any `/admin` address other than the sign-in page to `/admin/sign-in?next=<address>` when the cookie isn't valid. This is for convenience only: it's how the page that was asked for opens after sign-in (R1). `next` is followed only when it's an `/admin` path.
  - `requireAdmin()` is the guard. Every admin route file and every admin server action calls it first. Without a valid cookie it redirects to the sign-in page before anything is read or written (R4).
- **One `'use server'` file for admin actions** (`src/lib/admin-actions.ts`), separate from the shopper's `src/lib/actions.ts`, so every function in it is easy to check for its `requireAdmin()` call.

## Alternatives considered

- **Sessions in a database table:** sign-out could end a session on every device, but it needs a table, cleanup and a read on every admin request. For one person with one password, the signed cookie does the same job.
- **An auth library (Auth.js, Lucia, iron-session):** it brings providers, adapters or encryption that one password doesn't need. The signed cookie takes about 30 lines and `node:crypto`.
- **A separate signing secret beside the password:** a second setting to keep in step. Keying the HMAC with the password means changing the password is all it takes to sign everyone out.
- **The proxy as the only check:** Next.js advises against it, and a proxy bypass would then expose everything. The proxy only redirects, and the guard sits beside the data.
- **HTTP Basic auth:** the browser's own dialog can't show `Sai mật khẩu.`, can't sign out, and can't be tested with axe.

## Consequences

- Production needs `ADMIN_PASSWORD` set in Vercel before anyone can sign in. Until then the admin pages refuse every password, which is the safe failure.
- A stolen cookie works for up to 7 days, and signing out only clears the browser it's done on. Changing the password is the way to end every session.
- Nothing slows down password guessing (spec: no limit for now), so the password must be long. A rate limit would need its own store and a new decision.
- A session that runs out while a form is open sends Thy to the sign-in page when she saves, and what she typed is lost.
- Shopper accounts, when they come, use their own cookie and must not reuse `thy-admin` or `requireAdmin()`.
