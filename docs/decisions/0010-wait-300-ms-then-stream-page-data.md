# 0010. Pages wait up to 300 ms for their data, then stream it behind a skeleton

- **Status:** accepted
- **Date:** 2026-11-28
- **Raised by:** integrate-real-service

## Context

Pages now read the catalog and orders from the database on every load. The integrate-real-service spec asks for two things that pull against each other:

- **Statuses:** a page whose data can't be loaded answers with a server error (R15, R32), and an unknown order link answers 404 (R30), like unknown products and categories already do.
- **Skeletons:** the header and footer show at once, and if the data takes more than 300 ms, a skeleton fills the content area until it arrives (R31).

An HTTP status goes out with the first byte of the page. Once the header and a skeleton have been sent, the status can no longer change.

Checked 2026-11-28 with a throwaway Next.js 16.4.6 app, built and served with `next start`, then requested with curl and opened in Chromium:

- With a `loading.tsx` skeleton, every outcome answered **200**: data that arrived after 1.5 s, data that failed after 0 ms or 1.5 s, and `notFound()` after 0 ms or 1.5 s. The header and skeleton were sent first in every case.
- With a page that waits up to 300 ms for its data before rendering:
  - Data that settled within 50 ms answered **200** with content, **500** with the error page, or **404** with the not found page. No skeleton appeared.
  - Data that took 1.5 s sent the header and skeleton at **308 ms**, then the content, the error page or the not found page. It answered **200** in all three cases.
- In Chromium, both the error page and the not found page showed between the header and footer. Moving to a slow page by a link showed its skeleton (at about 870 ms on a cold first move), then its content.

Checked 2026-11-30 the same way (Next.js 16.4.6, `next build` + `next start`, curl, then Chromium after 2.5 s), counting `<meta name="robots" content="noindex">` tags so search engines don't index the error and not found pages sent with a 200:

| Case | Status | In the server's HTML | In Chromium's `<head>` |
|---|---|---|---|
| Not found, 20 ms | 404 | yes, in `<head>` | yes |
| Not found, 1.5 s | 200 | yes, added by Next.js, but in the body | yes, added by Next.js |
| Error, 20 ms | 500 | yes, added by Next.js | only with our tag in `error.tsx` |
| Error, 1.5 s | 200 | no, even with our tag in `error.tsx` | only with our tag in `error.tsx` |

Next.js already marks a not found page `noindex` on both paths. An error page needs its own tag, and when the error comes after the skeleton, the tag appears only once the browser has run the page's code, because the error page is then drawn in the browser rather than on the server.

## Decision

- **Pages read their data on the server and wait up to 300 ms for it.** A shared server component, `WhenReady` (`src/components/WhenReady.tsx`), takes the page's data promise, a render function and the page's skeleton:
  - If the data settles within 300 ms, it renders the page with no `Suspense` boundary, so a failure gives a 500 (with the error page) and a missing item gives a 404.
  - Otherwise it renders the skeleton in a `Suspense` boundary, and the content streams in when the data arrives.
- **No `loading.tsx` files.** They would send the skeleton before any data, which loses every status.
- **Every database read gives up after 10 seconds** (R32) and is treated as a failure.
- **The error page tells search engines not to index it.** `error.tsx` renders `<meta name="robots" content="noindex" />` beside `LoadError`, and React moves it into `<head>`. Not found pages need nothing, since Next.js adds the same tag itself. This keeps the error and not found pages sent with a 200 out of search results.
- **Writes go through server actions** (cart changes and placing an order). They need no address of their own, and they run one at a time per browser, in the order the shopper made them.
- **The cart loads in the browser after the page starts up**, through a server action, as it does today from localStorage ([decision 0007](0007-nextjs-app-router-on-vercel.md)). The server-rendered page never depends on the cookie, so pages stay the same for every shopper.
- **Layout parts that need the catalog** (footer links, desktop category sidebar) get the same request's catalog promise and render it in their own small `Suspense` boundary. A failed read shows them without category links instead of breaking the page. Layouts don't re-render when the shopper moves between pages, so these parts show the catalog as of the last full page load. Page content is always read fresh.

## Alternatives considered

- **`loading.tsx` skeletons:** header and skeleton truly at once, but every page answers 200 whatever happens, including unknown products and categories (a regression from nextjs-migration R13).
- **No streaming (always wait for data):** every status is right, but a slow database shows a blank tab with no header for as long as it takes, up to 10 s. That breaks R31 outright.
- **Holding back only the status, not the page:** not possible over HTTP.

## Consequences

This is a change to the spec as written. The integrate-real-service spec needs these updates before `/implement`:

- **R31:** the header and footer show within 300 ms, together with the content if it's ready, otherwise with the skeleton. They no longer show before the content on a fast load.
- **R15 and R30:** the status is a server error or 404 when the problem shows within 300 ms. That covers a database that refuses connections and an order code that doesn't exist on a database that's awake. Past 300 ms, the same error or not found page shows, but with a 200 status.
- **R32:** after 10 s the error page shows, with a 200 status, since the skeleton was sent long before.
- **New R33:** the error page and every not found page are marked `noindex` for search engines, whatever their status.

Other consequences:

- The first visit after Neon has gone idle ([decision 0008](0008-postgres-on-neon-through-vercel.md)) usually takes the skeleton path.
- Every page waits up to 300 ms before its first byte, which is within what the spec allows (no speed limit).
- A failure after the skeleton has been sent logs a React error in the console. R19 only covers a working service, so this is accepted.
- On a slow error, only crawlers that run the page's code (Google does) see the `noindex` tag. A crawler that reads only the server's HTML sees a 200 page with no tag.
- Admin and account pages follow the same pattern: route file → `WhenReady` → page component.
