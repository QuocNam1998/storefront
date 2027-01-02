# 0017. Sign-in tries are counted in Postgres

- **Status:** accepted
- **Date:** 2027-01-02
- **Raised by:** limit-sign-in-guesses

## Context

[Decision 0012](0012-admin-sign-in-with-one-password.md) left password guessing unlimited, and noted that a limit would need its own store and a new decision. The server keeps nothing between requests except in Postgres, so the count has to live somewhere.

David wants full control of the limit, so it should be in this repository (2027-01-02).

Checked 2027-01-02 in Vercel's docs: Vercel sets the `x-forwarded-for` header to the visitor's address and overwrites whatever the visitor sent, to prevent faking it ([request headers](https://vercel.com/docs/headers/request-headers)). Visitors reach Vercel over IPv4 only ([DNS](https://vercel.com/docs/domains/working-with-dns)), so one address can't be swapped for millions of neighbors, as it could with IPv6.

## Decision

- **One small table, `sign_in_tries`,** holds one row per internet address: the IP, its count of tries, when that count began (`started_at`) and its latest try (`last_tried_at`), both in UTC. Each try overwrites the IP's row.
- **Each try is counted before the password is checked,** in one SQL statement that adds the try and returns the count. Tries sent at the same moment are each counted, so sending many at once doesn't get past the limit.
- **Over 5 in 10 minutes, the password isn't checked at all.** The 10 minutes run from the first try, and tries made while blocked don't extend them.
- **Signing in sets the IP's count to 0 and keeps the row,** so only wrong passwords add up. Rows are never deleted for now, at David's request, so the table is also a record of which IPs tried and when they last did.
- **The check is inside `signIn` itself,** so it holds whichever page's address the try is sent to. A try that Next.js passed on from another page (`x-action-forwarded`) is refused outright: Next.js sends it as a new request (`createForwardedActionResponse` in `next/dist/server/app-render/action-handler.js`), so its address could be the server's.
- **It adds to 0012 and doesn't replace it.** The password, the cookie and `requireAdmin()` are unchanged.

## Alternatives considered

- **A rate-limit rule in Vercel's Firewall:** no code or table, and refused tries never reach the site. But it lives in Vercel's settings, where the repository's tests can't see it, it counts right passwords too, it counts separately in each Vercel region, and renaming `signIn` would silently turn it off. This was the first draft of this decision, changed at David's request.
- **A counter in Redis:** one more service for one number.
- **Counting in the server's memory:** each server instance counts separately and forgets when it stops.
- **One limit for all addresses together:** anyone could lock Thy out by guessing wrong.

## Consequences

- The limit is code: it's reviewed, tested and changed like the rest, and works the same on any computer.
- Every try, refused ones included, is one small write to the database. Loading a store page already reads the database, so this opens no new way to overload it.
- Signing in now needs the database. The admin pages already do.
- The database keeps every IP that tried to sign in, with no end date. An IP is personal data and the table only grows, so a later decision may set how long to keep them. The password tried is never stored.
- The limit trusts `x-forwarded-for`, which is safe only where the host overwrites it. Moving off Vercel, or putting a proxy in front, means checking this again.
- Someone with many addresses gets 5 tries from each, so the password must still be long and random.
