# 0013. The store and the admin pages each have their own layout

- **Status:** accepted
- **Date:** 2026-12-23
- **Raised by:** implement-admin-feature

## Context

The root layout (`src/app/layout.tsx`) holds the whole store around every page: the cart store, header, footer, cart drawer and the shopper's notice. The admin pages (implement-admin-feature) need none of it. They mustn't load a cart, link to the store, or show the shopper's maintenance banner (R38). In the App Router a nested layout can only add to its parent, never take parts away, so the store's frame can't stay in the root layout. Any later feature that adds a route, such as shopper accounts, needs to know which frame it goes in.

## Decision

- **The root layout keeps only the document:** `<html lang="vi">`, `<body>`, the page details (title, description, icon, theme color) and the stylesheet.
- **The store's frame moves to `src/app/(store)/layout.tsx`**, unchanged: the cart store, skip link, header, notice, footer and cart drawer. It also gets the closed-store banner and the maintenance page (decision 0014). Every store route moves under `(store)/` (`(shop)/`, `cart/`, `checkout/`, `order/`, `p/`), along with `error.tsx` and `not-found.tsx`. A route group doesn't appear in the address, so no address changes.
- **Unknown store addresses get a catch-all page,** `src/app/(store)/[...missing]/page.tsx`, which only calls `notFound()`. Without it, an unmatched address would render the root not-found page, which no longer has the header and footer.
- **The admin pages live in `src/app/admin/`.** `admin/layout.tsx` marks every admin page `noindex` (R5), the sign-in page included. `admin/(signed-in)/layout.tsx` adds the admin frame (navigation, store open or closed, `Đăng xuất`) around every page but sign-in. It has its own `error.tsx`, `not-found.tsx` and `[...missing]` catch-all, so its error and not found pages keep the admin frame and link back to `/admin`.

## Alternatives considered

- **Hide the store frame on `/admin` addresses from inside it** (checking the path in the header, footer and cart): every store component would need to know about the admin pages, and the cart would still load on admin pages.
- **Two root layouts** (`(store)/layout.tsx` and `admin/layout.tsx`, each with its own `<html>`): moving between them reloads the page, which is fine. But with no top-level layout, an unmatched address needs `global-not-found`, which is still experimental in Next.js 16.
- **A separate admin app:** two deployments and two copies of the database code. Decision 0007 chose Next.js partly so the admin could live in this codebase.

## Consequences

- Every store route file moves folder once. Addresses, statuses and markup stay the same. The existing browser tests check that, including 404 and `noindex` for unknown addresses.
- A new shopper page goes under `(store)/`, and a new admin page under `admin/(signed-in)/`.
- Store and admin pages share `src/index.css`, the theme and `src/components/ui/`.

## Update, 2026-12-23: two root layouts after all

Implementation step 1 found that the store catch-all changes what an unknown address sends. Checked on Next.js 16.4.6 with the production build. `curl` of `/khong-co-trang-nay` gave these results:

- **Before this feature:** a 404 with the header, the footer, `noindex` and `Không tìm thấy trang` in the HTML.
- **With the catch-all:** still a 404 with `noindex`, but the HTML was an empty error shell, with the header, footer and not found page only in the page's data, for the browser to draw. A page that calls `notFound()` is always sent that way ([nextjs-migration feature decision 0001](../features/_archive/nextjs-migration/decisions/0001-unknown-category-not-found-drawn-in-browser.md)), so with JavaScript off an unknown address would be blank. Only an address that matches no page gets a fully rendered not found page, and that one renders inside the top-level layout, which no longer had the store frame.

So the plan's fallback applies:

- **There is no `src/app/layout.tsx`.** `src/app/(store)/layout.tsx` is the store's root layout: `<html lang="vi">`, `<body>`, the page details, the stylesheet and the store frame. `src/app/admin/layout.tsx` is the admin pages' root layout, with its own `<html lang="vi">` and `noindex`.
- **Unmatched addresses get `src/app/global-not-found.tsx`**, which draws the store layout around the store's not found page. It needs `experimental.globalNotFound` in `next.config.ts`. With it, `/khong-co-trang-nay` and `/a/b/c` answer 404 with the header, the footer, `noindex` and the not found heading in the HTML, as before.
- **There is no `(store)/[...missing]` catch-all.** The admin catch-all, `admin/(signed-in)/[...missing]`, stays: an unknown admin address matches it, so its not found page keeps the admin frame.
- Unknown categories and products, which call `notFound()`, are drawn in the browser as before. That's unchanged from the last release, checked the same way.
- Moving between the store and the admin pages reloads the page. Nothing links between them (R5).
- **Risk:** `globalNotFound` is experimental. If a Next.js upgrade changes or drops it, `server.spec.ts`'s JavaScript-off check of an unknown address fails.
