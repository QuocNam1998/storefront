# 0017. The sign-in limit is a rule in Vercel's Firewall

- **Status:** proposed
- **Date:** 2027-01-01
- **Raised by:** limit-sign-in-guesses

## Context

[Decision 0012](0012-admin-sign-in-with-one-password.md) left password guessing unlimited, and noted that a limit would need its own store and a new decision. The server keeps nothing between requests except in Postgres, so a limit has to be counted somewhere.

Checked 2027-01-01 in Vercel's docs ([rate limiting](https://vercel.com/docs/vercel-firewall/vercel-waf/rate-limiting), [rule parameters](https://vercel.com/docs/vercel-firewall/vercel-waf/rule-configuration)): every plan can limit requests by internet address, in windows of up to 10 minutes. The free plan gets one such rule per project, with 1,000,000 allowed requests included. A rule can match a Next.js server action by its name.

## Decision

- **One Firewall rule limits sign-in tries** to 10 in 10 minutes per internet address, and answers 429 beyond that.
- **It matches the action's name,** `src/lib/admin-actions.ts#signIn`, not the address `/admin/sign-in`. Next.js forwards an action sent to any page to the page that has it (`selectWorkerForForwarding` in `next/dist/server/app-render`), so a rule on the address could be walked around.
- **It adds to 0012 and doesn't replace it.** The password, the cookie and `requireAdmin()` are unchanged.

## Alternatives considered

- **Counting tries in Postgres:** it would be in the repository, testable, and able to count only wrong passwords. But it needs a table, cleanup, and a database write for every guess, which lets a guesser use up Neon's free hours.
- **A counter in Redis:** one more service for one number.
- **Counting in the server's memory:** each server instance counts separately and forgets when it stops.
- **Vercel's own password or login in front of the site:** it covers whole deployments, so shoppers would meet it too.

## Consequences

- No code, table or package, and refused guesses never reach the site or the database.
- The rule lives in Vercel's settings, outside the repository and its tests. Moving or renaming `signIn` silently turns the limit off until the rule is changed too.
- The project's one free rate-limit rule is taken. A later feature that wants a limit, such as shopper accounts, has to share this rule, count in Postgres, or need a paid plan.
- The limit is per address and per Vercel region, so the password must still be long and random.
