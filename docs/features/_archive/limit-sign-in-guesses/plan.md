# Plan: limit-sign-in-guesses

Spec: [spec.md](spec.md)

## Approach

The limit is our own code: one small table, one new file and a few lines in `signIn` ([decision 0017](../../../decisions/0017-sign-in-tries-counted-in-postgres.md)). No new dependency, and nothing to set in Vercel.

**Counting.** `sign_in_tries` has a row per internet address. `countTry(ip)` adds the try and returns the count in a single statement, so tries sent together can't slip past:

```sql
insert into sign_in_tries (ip) values (${ip})
on conflict (ip) do update set
  tries = case when sign_in_tries.tries = 0 or sign_in_tries.started_at <= now() - interval '10 minutes' then 1 else sign_in_tries.tries + 1 end,
  started_at = case when sign_in_tries.tries = 0 or sign_in_tries.started_at <= now() - interval '10 minutes' then now() else sign_in_tries.started_at end,
  last_tried_at = now()
returning tries
```

**Signing in.** `signIn` in `admin-actions.ts` does, in order:

1. Returns `'blocked'` for a try that came by way of another page, which Next.js marks with the `x-action-forwarded` header. The sign-in page never causes this. Next.js passes such a try on with a request of its own, so it could be counted under the server's address instead of the visitor's.
2. Reads the address from `x-forwarded-for`, which Vercel sets and visitors can't fake, and calls `countTry`. Over 5, it returns `'blocked'` without checking the password.
3. Checks the password as now. A wrong one returns `'wrong'`.
4. On the right one, `clearTries(ip)` sets that IP's count to 0. No row is ever deleted. Then the cookie and redirect, as now.

**The page.** `SignIn` already shows `Sai mật khẩu.` in a line that screen readers announce. Its `wrong` flag becomes the last answer, `'wrong'` or `'blocked'`, and the same line shows the matching message.

## Files

| File | Change |
|---|---|
| `db/migrations/0007_sign_in_tries.sql` | New: the table, with `ip` as its key, `tries` starting at 1, and `started_at` and `last_tried_at` at now. Both are `timestamptz`, which Postgres stores in UTC |
| `src/lib/sign-in-tries.ts` | New: `countTry`, `clearTries` and the limit. Separate from `admin-session.ts` because `proxy.ts` loads that file on every admin request and doesn't need the database |
| `src/lib/admin-actions.ts` | `signIn` counts first, and can answer `'blocked'` |
| `src/views/admin/SignIn.tsx` | Shows the message for a blocked try |
| `src/lib/sign-in-tries.test.ts` | New: the counting rules |
| `src/lib/db.test.ts` | Its list of tables gains the new one |
| `e2e/admin-database.spec.ts` | Browser tests below. They go here because they change data |
| `README.md` | Admin pages section: the limit, where to see the IPs, and how to unblock one |
| `docs/architecture.md` | Last step: the database, admin sign-in and admin actions rows |
| `CHANGELOG.md`, `package.json` | A patch version, 0.8.1 |

## Steps

- [x] **1. Counting:** the migration and `sign-in-tries.ts`, with unit tests (R1, R2, R5, R7).
- [x] **2. The check in `signIn`** (R1, R2, R3, R5).
- [x] **3. The message** in `SignIn` (R4).
- [x] **4. Browser tests** for R1 to R6.
- [x] **5. Visual check** with the storefront-ui skill at 412 and 1280 px (R6).
- [x] **6. Docs and version,** then the full checks.

Steps 1 to 3 are the whole feature, each small enough to read in one sitting.

## Tests

| Req | Proved by |
|---|---|
| R1 | `sign-in-tries.test.ts`: the 6th try is over the limit, and a row made 10 minutes old starts again at 1, including after tries made while blocked. `admin-database.spec.ts`: 5 wrong, then the right one is refused |
| R2 | `sign-in-tries.test.ts`: 50 calls at once give 5 within the limit. `admin-database.spec.ts`: the right password sent to `/` instead of the sign-in page doesn't sign in |
| R3 | `admin-database.spec.ts`: from the blocked address, add to the cart and open `/admin/orders` in a browser signed in earlier. Sign in from another address |
| R4 | `admin-database.spec.ts`: the message, the typing kept, and the field focused and not marked wrong |
| R5 | `sign-in-tries.test.ts`: clearing starts the count again. `admin.spec.ts` already covers `Sai mật khẩu.` |
| R6 | `admin-database.spec.ts`: both widths with the message showing, with the accessibility checks |
| R7 | `sign-in-tries.test.ts`: three tries leave one row with the IP, a count of 3 and the latest time; a refused try moves the latest time but not the start; clearing leaves the row with a count of 0, and leaves an old row from another IP alone |

Browser tests give themselves an address through the `x-forwarded-for` header, which works only off Vercel, so blocking one test never blocks another.

## Risks

- **The table only grows,** by one small row per IP. That's fine at this store's size. IPs are personal data, so a later change may want to delete old ones.
- **Thy can be blocked by someone on the same network,** for up to 10 minutes. A browser already signed in isn't affected. If it's urgent, deleting the IP's row in `sign_in_tries` in Neon's SQL editor unblocks at once.
- **Someone with many addresses gets 5 tries from each.** The long random password covers this.
- **Faking the address** would get around the limit. Vercel overwrites the header, so it's checked once on the live site: a try with a made-up `x-forwarded-for` must be counted under the real address.
