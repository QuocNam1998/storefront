# integrate-real-service: plan

Spec: [spec.md](spec.md). Decisions: [0008](../../../decisions/0008-postgres-on-neon-through-vercel.md) (database, driver, migrations, environments), [0009](../../../decisions/0009-store-tables.md) (tables), [0010](../../../decisions/0010-wait-300-ms-then-stream-page-data.md) (how pages wait for data), feature [0001](decisions/0001-old-product-ids-kept-as-database-ids.md) (old product ids). All four are `accepted`. The spec's R15, R30, R31 and R32 follow 0010, and R33 comes from it.

## Approach

Postgres on Neon, reached with plain SQL through `postgres` (postgres.js) from server code only (0008). The tables are David's three plus the columns the spec needs, a cart table and two order tables (0009). The starting catalog is a migration, so every new database, production included, holds exactly today's catalog (R3).

**Reading the catalog.** One server function, `getCatalog()` in `src/lib/db.ts`, reads every category, product and pack *for sale* in three queries and returns a `Catalog`: the same nested shape the views use today (categories with subcategories, products with packs).
- It's wrapped in React's `cache()`, so a request reads the database once however many parts ask.
- It calls Next's `connection()`, so every page that uses it renders per request (R4) and the build never needs a database.
- It gives up after 10 s (R32).
- It drops packs that are inactive or sold by weight, and products left with no pack (R25, R26). It never selects brand, barcode, SKU or attributes (R27).
- A pack's `price` is the deal price when there is one, and `wasPrice` is then the regular price. The UI keeps using `price`/`wasPrice` unchanged.

**Pages.** Each route file passes its data promise to `WhenReady` (`src/components/WhenReady.tsx`). It waits up to 300 ms: data that's ready renders straight away, so a failure gives 500 and a missing item 404. Slower data streams in behind the page's skeleton, and a failure or missing item after that shows the same error or not found page with a 200 (R15, R30, R31, R32, 0010).
- The views stay client components. They take the `catalog` as a prop instead of importing it, and keep their lookups, which become functions of the catalog in `src/data/catalog.ts`. Most view changes are mechanical: `products` → `catalog.products`, `productsInCategory(id)` → `productsInCategory(catalog, slug)`.
- The root layout and the shop layout pass the same request's catalog promise to the footer and the desktop sidebar, which read it in a small `Suspense` and show no category links if the read failed.
- `src/data/catalog.ts` keeps the types, the lookups and each category's look (tint, icon color, subcategory icon) keyed by slug, with a neutral look and a generic icon for unknown slugs (R24). The 24 products leave the code.

**Stock.** Each pack has a stock count. `stockLevel(stock)` and the threshold of 10 go into `src/lib/store.ts` with the other store rules, and `STOCK_TEXT` moves there with them (R5).
- Tiles read their first pack, and the product page reads the chosen pack.
- `QuantityStepper` takes a `max`, which is the smaller of stock and 99 (R6).
- Placing an order locks the order's pack rows (`SELECT … FOR UPDATE`, in pack id order so two orders can't deadlock), checks every line, and either takes the stock off and saves the order, or changes nothing (R7). The `stock >= 0` check in the table is the last guard.

**Cart.** It's kept in `cart_items` under a random shopper id, held in an httpOnly cookie `thy-shopper` that is set on the first cart change, or when an old cart is moved (R8). Setting a cookie in a server action makes Next.js render the current page again. Found in step 6: on a first visit to a not found page that dropped its `noindex` tag and doubled its description, so a cart load without a cookie just returns an empty cart. `src/lib/actions.ts` holds the server actions: `loadCart`, `changeCart` and `placeOrder`. They read the cookie and call plain functions in `src/lib/carts.ts` and `src/lib/orders.ts`, which tests call directly.
- `CartProvider` (`src/store/cart.tsx`) keeps its `loaded` flag and context shape. On start-up it calls `loadCart`, passing any cart saved by the previous version (R9), then deletes `thy-store.cart` and `thy-store.orders` from the browser (R9, R13).
- Each change shows at once through React's `useOptimistic` and is sent as the line's new quantity. Server actions run one at a time in order. When one fails, the optimistic state falls back to the last cart the server confirmed, and a notice shows (R16).
- Cart lines come back from the server already joined with their product name, slug, pack label, price, stock and look, so the drawer, panel, bar and cart page don't need the catalog.
- Loading drops lines whose pack is gone or not for sale (R8, R25). It doesn't cut quantities, so checkout can report a shortfall (R7). Only the one-time move of an old cart cuts quantities to what R6 allows (R9). Old lines are matched by product id and SKU (feature decision 0001).

**Orders.**
- The confirmation link is `/order/<code>`, where the code is 16 random bytes in base64url. The order number comes from a sequence and isn't in the link (R11, R12).
- `placeOrder` checks the form again on the server, using the same checks as checkout, which move to `src/lib/checkout.ts` now that they have a second caller. It then works out every price and total from its own catalog and store rules (R10).
- It compares each line with the price checkout showed and reports every problem at once: short of stock, no longer for sale, price changed (R7, R25, R29). Checkout shows them in an alert, moves focus to the first one, and swaps its lines for the fresh ones the server sent back.
- Order lines copy the name, pack label and price (R28).
- An unknown code calls `notFound()`, and `order/[code]/not-found.tsx` shows today's "order not found" page (R30). Old `/order/THY-…` links are just unknown codes.

**Images.** `ProductImage` shows a photo only when its address is a path on this site or on a host in `TRUSTED_IMAGE_HOSTS`, a list kept in `ProductImage.tsx`, its only user (R21). Otherwise it shows the placeholder.
- On a load error it swaps to the placeholder. An image that failed before React started up is caught on mount by checking `complete && naturalWidth === 0` (R22).
- The browser never sees an untrusted address, because the `<img>` is never rendered.

**Skeletons, errors, messages.**
- `src/components/Skeletons.tsx` holds one plain block and the page shapes. The tile grid reuses `ProductGrid`'s grid classes, so the columns match.
- A page skeleton has `aria-busy`, says `Đang tải…` once in a status region, and is hidden from Tab. Its pulse already stops under reduced motion through the existing rule in `index.css`.
- The cart parts' skeleton shows only after a 300 ms timer, since the cart loads in the browser. The server already waits 300 ms for pages, so their skeletons show as soon as they arrive.
- `src/app/error.tsx` renders `LoadError`, with the message and a `Thử lại` button that reloads the page (R15), plus a `noindex` robots tag (R33). Not found pages already get that tag from Next.js on both paths (checked in 0010). The category route now calls `notFound()` on the server, so an unknown category gets the tag too.
- The three texts that mentioned the browser change to the spec's exact wording: checkout's demo note (R14), the footer's demo note (R34) and the order-not-found sentence (R30, heading unchanged).
- `CartNotice` is a polite live region fixed below the header, so it can never cover the bottom bars, and it clears itself after 5 s (R16, R18).

**Tests and databases.**
- Unit tests that touch the database run in Node against `storefront_test`, reset by Vitest's global setup, one file at a time.
- Browser tests reset the same database in Playwright's global setup and create one known order for the page list.
- Tests that change the catalog, or make the database slow or unreachable, live in `e2e/database.spec.ts` and `e2e/loading.spec.ts`. They run in a third Playwright project, `database`, with one worker, after the other two projects finish, so they never change what a parallel test sees.
- A small TCP proxy, `e2e/db-proxy.mjs`, which Playwright starts as a second web server, sits between the built store and Postgres. A test can tell it to delay or drop connections, so R15, R31 and R32 are tested against the real server with no test code in the store.

**Reused, not rewritten:** every view's layout and markup, `ProductGrid`, `ProductTile`, `CartLineRow`, `OrderTotals`, `FreeDeliveryProgress`, `DealMarks`, `QuantityStepper`, the shadcn components, every price rule in `src/lib/store.ts`, `searchProducts` (now given the catalog), the checkout form and its checks (moved, not changed), and `OrderConfirmation`'s markup.

**New abstractions:**
- `WhenReady`: every route needs the same wait.
- `Skeletons`: seven pages share the block.
- `getCatalog`, `carts.ts` and `orders.ts`: each is the one place its table is read or written.
- `actions.ts`: server actions must sit in a `'use server'` file.

## Files

### Tooling and environments

| File | Change |
|---|---|
| `package.json` | Add the `postgres` dependency, the database driver (0008). Add scripts `db:migrate` (`node db/db.mjs migrate`) and `db:reset` (`node db/db.mjs reset`, local only). Version `0.3.0` in the last step. |
| `compose.yaml` | New. Local Postgres 17 on port 5433 in Docker, so a developer gets the databases with one command. |
| `db/local-init.sql` | New, one line. Creates `storefront_test` next to `storefront_dev` when the container first starts. |
| `db/db.mjs` | New. Applies `db/migrations/*.sql` in order inside transactions and records them in `schema_migrations`. `reset` drops the schema and migrates again, and refuses any host but `localhost`/`127.0.0.1`. Exports `TEST_DATABASE_URL` and `reset()` for the test configs. Plain `.mjs`, so Node runs it with no build step. |
| `db/db.test.mjs` | New. `reset` refuses a non-local address (R2). |
| `db/migrations/0001_store_tables.sql` | New. The tables, checks and sequence in 0009. |
| `db/migrations/0002_starting_catalog.sql` | New. Today's 3 categories, 12 subcategories, 24 products (ids 1–24, feature decision 0001) and 32 packs. SKUs are `<product slug>-<old pack id>`, stock is 100 except 5 for `Hộp 330 ml` and 0 for `Chai 650 ml`, and brand, barcode, image and attributes are empty (R3). |
| `.env.example` | New. Shows the one setting, `DATABASE_URL`, for local development. The real value goes in the git-ignored `.env.local`. |
| `vercel.json` | New. `buildCommand: "pnpm db:migrate && pnpm build"`, so a deploy brings its database up to date (0008). |
| `.github/workflows/ci.yml` | Add a `postgres:17` service on 5433 with `storefront_test`. The tests reset it themselves. |
| `vitest.config.ts` | `env.DATABASE_URL` = `TEST_DATABASE_URL`, a `globalSetup` that resets the test database, `fileParallelism: false` (the database tests share one database), and `db/*.test.mjs` in `include`. |
| `src/test/setup.ts` | `localStorage.clear()` only where `localStorage` exists, since database tests run in Node. |
| `src/test/db-setup.ts` | New. Vitest global setup that calls `reset(TEST_DATABASE_URL)`. |
| `playwright.config.ts` | Two web servers: `node e2e/db-proxy.mjs`, then the built store with `DATABASE_URL` pointing through the proxy. Add `globalSetup`, and a `database` project (desktop Chrome, `workers: 1`, `dependencies` on the other two) for `database.spec.ts` and `loading.spec.ts`, which the other two projects ignore. |

### Server code (`src/lib/`, `src/components/`, `src/app/`)

| File | Change |
|---|---|
| `src/lib/db.ts` | New. The `sql` client from `DATABASE_URL`, retrying a failed connection within 100 ms (`backoff: 0.1`; postgres.js otherwise waits up to 20 s, so the store kept failing after the database was back, found in step 4), `withTimeout` (10 s), and `getCatalog()` (cached per request, for sale only, no brand, SKU, barcode or attributes). |
| `src/lib/carts.ts` | New. `readCart(shopperId)` (joined lines, drops unsellable ones), `setLine(shopperId, packId, qty)` (caps at stock and 99, 0 removes), `moveOldCart(shopperId, lines)` (R9, feature decision 0001). |
| `src/lib/orders.ts` | Rewritten. The `Order` type stays. `createOrder(shopperId, form, shownPrices)` (named apart from the `placeOrder` action that calls it) is one transaction: lock, check, take stock, save the order with its number, code and copied lines, empty the cart. It returns either the order code or the problems with fresh lines. `getOrder(code)` reads an order. The localStorage code goes. |
| `src/lib/actions.ts` | New, `'use server'`. `loadCart`, `changeCart`, `placeOrder`, which read or set the `thy-shopper` cookie and call `carts.ts`/`orders.ts`. |
| `src/lib/checkout.ts` | New. The form type, `validate` and `CHECKS` move here from `Checkout.tsx` (second caller: `placeOrder`). Also `problemText(problem)` for `chỉ còn N`, `không còn bán` and `giá mới … (trước đây …)`. |
| `src/lib/store.ts` | Add `LOW_STOCK_LIMIT = 10`, `stockLevel(stock)` and `STOCK_TEXT` (moved from the catalog). `Pack`/`Unit` types now come from the reworked catalog types. |
| `src/lib/search.ts` | `searchProducts(catalog, query)`. Same matching. |
| `src/data/catalog.ts` | Data removed. Keeps the types (with numeric product and pack ids, slugs for categories, `stock` on `Pack`, and `image: string \| null`), `categoryLook(slug)` and `subcategoryIcon(slug)` with neutral fallbacks, and the lookups as functions of a `Catalog`. |
| `src/components/WhenReady.tsx` | New. Waits up to 300 ms, then renders or streams behind the skeleton (0010). |
| `src/components/Skeletons.tsx` | New. The block, plus tile grid, product, cart lines and totals, and order shapes, and the cart-part shapes behind a 300 ms timer. |
| `src/components/ProductGrid.tsx` | Export its grid classes for the tile skeleton. |
| `src/components/ProductImage.tsx` | Client component: trusted hosts, a load error falls back to the placeholder, the look comes from slugs. |
| `src/components/ProductTile.tsx` | First pack's stock state, and the stepper's `max`. `Đã đạt số lượng còn trong kho` shows under the stepper once the line reaches stock. Adds by pack id. |
| `src/components/QuantityStepper.tsx` | `max` prop, defaulting to `MAX_QTY`. Its buttons are marked unavailable rather than disabled, so reaching a limit keeps keyboard focus (R18, found in step 7: a disabled `+` dropped focus to the page). `StockLimitNote`, the R6 message in a polite live region, used by tiles, cart lines and the product page. |
| `src/components/CartLineRow.tsx` | Stepper `max` from the line's stock, and the R6 message. |
| `src/components/SiteChrome.tsx` | `NAV_LINKS` becomes `navLinks(catalog)`. `SiteFooter` reads the catalog promise for its links, and its demo note becomes R34's text. `CartCount` shows a skeleton while loading. New `CartNotice` (R16). |
| `src/components/ShopLayout.tsx` | The sidebar reads the catalog promise. Cart panel and bar skeletons while the cart loads (R31). |
| `src/components/CartSheet.tsx` | Skeleton while the cart loads, instead of a false `Giỏ hàng đang trống.` (nextjs-migration R7, R31). |
| `src/store/cart.tsx` | Server cart through the actions, `useOptimistic`, the notice on failure, the one-time move of an old cart, and removing old keys. Same context fields plus `notice`. |
| `src/app/layout.tsx` | Passes `getCatalog()` (failure → `null`) to the footer. Renders `CartNotice`. |
| `src/app/error.tsx` | New. Renders `LoadError` (R15) and the `noindex` robots tag (R33). |
| `src/app/(shop)/layout.tsx` | Passes the catalog promise to `ShopLayout`. |
| `src/app/(shop)/page.tsx`, `deals/page.tsx`, `search/page.tsx`, `c/[slug]/page.tsx` | `WhenReady` with `getCatalog()`, the tile skeleton and the view. The category route calls `notFound()` for an unknown slug. |
| `src/app/p/[slug]/page.tsx` | No more prebuilt slugs. `WhenReady`, product skeleton, `notFound()` for an unknown or unsellable product. Its not found page is then drawn in the browser, like an unknown category's (spec, nextjs-migration R6). |
| `src/app/cart/page.tsx`, `checkout/page.tsx` | Unchanged apart from the views' skeletons. |
| `src/app/order/[id]/` → `src/app/order/[code]/` | `page.tsx` uses `WhenReady` with `getOrder(code)` and the order skeleton, and calls `notFound()` for an unknown code. New `not-found.tsx` renders the order-not-found view (R30). |

### Views (`src/views/`)

| File | Change |
|---|---|
| `Home.tsx`, `Deals.tsx`, `Search.tsx`, `Category.tsx` | Take `catalog`. Lookups become functions of it. The category in-stock filter reads the first pack's stock. |
| `ProductPage.tsx` | Takes `catalog`. Stock state of the chosen pack (R5). The quantity cap is stock minus what the cart already holds, and `Thêm`/`Mua ngay` are disabled at the cap with the R6 message. |
| `Cart.tsx` | Lines and totals skeleton while loading. |
| `Checkout.tsx` | Imports the form checks. `placeOrder` action, `Đang đặt hàng…` while pending, the problems alert with focus, fresh lines, failure message (R7, R17, R25, R29). Demo note becomes R14's text. Skeleton while the cart loads. |
| `OrderConfirmation.tsx` | Takes the `order` as a prop, so there's no more effect or localStorage. The "not found" part becomes `OrderNotFound`, with the same heading and R30's sentence, which shows no order number. |
| `LoadError.tsx` | New. The R15 message and `Thử lại`. |

### Tests

| File | Change |
|---|---|
| `src/test/catalog.ts` | New. A small hand-made `Catalog` for component and lookup tests. It's test data, not site code. |
| `src/lib/db.test.ts` | New, Node, database. Starting catalog (R3), refusals (R23), `getCatalog` filtering and ordering (R25, R26, R27), and the appendix check moved from `catalog.test.ts`. |
| `src/lib/carts.test.ts`, `src/lib/orders.test.ts` (rewritten), `src/lib/checkout.test.ts` | New or rewritten, database. See Tests. |
| `src/data/catalog.test.ts` | Lookups over the fixture, and the look fallbacks (R24). |
| `src/lib/store.test.ts`, `src/lib/search.test.ts` | `stockLevel` (R5), and search over the fixture. |
| `src/store/cart.test.tsx` | Actions mocked: optimistic add and revert with notice (R16), the old cart sent once then removed (R9, R13). |
| `src/components/ProductTile.test.tsx`, `ProductImage.test.tsx` | Fixture. Stock states and the R6 message. Trusted hosts and load-error fallback (R21, R22). |
| `src/source.test.ts` | New. No category or product name, or product description, from the database appears in `src/` outside tests, apart from the store's own description in `layout.tsx` (R3). |
| `e2e/db.ts` | New. Test-database helpers: reset, set a pack's or product's fields by SKU or slug, put a cart behind a cookie, create the known order. |
| `e2e/db-proxy.mjs` | New. TCP proxy with an HTTP switch for delay and down. |
| `e2e/keyboard.ts` | New. `tabTo`, moved from `quality.spec.ts` now that `loading.spec.ts` uses it too. |
| `e2e/accessible.ts` | New. `expectAccessibleAtBothWidths`, moved from `loading.spec.ts` now that `database.spec.ts` and `checkout.spec.ts` check each new message with it too (R18). |
| `e2e/shopper.ts` | New. Filling checkout, placing the order and waiting for the server's answer, used by `checkout.spec.ts` and `database.spec.ts`. |
| `e2e/global-setup.ts` | New. Reset, then create the known order. |
| `e2e/seed.ts` | `ORDER` gets its code. `PAGES` uses `/order/<code>` and adds `/order/THY-123456` for R30. `seed()` puts the cart behind a cookie instead of localStorage. |
| `e2e/server.spec.ts`, `e2e/checkout.spec.ts`, `e2e/browse.spec.ts`, `e2e/quality.spec.ts` | Read catalog facts from the test database instead of importing the catalog. Seed carts through the database. Replace the localStorage tests with R9/R13. Add the new messages, skeletons and error page to the axe and width checks. |
| `e2e/database.spec.ts`, `e2e/loading.spec.ts` | New, in the `database` project. See Tests. |

### Docs

| File | Change |
|---|---|
| `docs/architecture.md` | No longer true once this ships: Purpose ("there's no API or database yet"), Components (Catalog, Cart store, Orders, Routes), Data flow (all six points and the closing line), Tech stack ("Browser localStorage is the only storage"), Conventions (layout `data/`, running and testing now need the database). Updated in the last step. |
| `CLAUDE.md` | DRY line: products live in the database (starting data in `db/migrations/`). `src/data/` holds the catalog's types and look. |
| `docs/decisions/0007-nextjs-app-router-on-vercel.md` | One dated line under Consequences: the catalog moved to the server in integrate-real-service (0008–0010). |
| `README.md` | "Run it": `docker compose up -d`, copy `.env.example` to `.env.local`, `pnpm db:migrate`. |
| `CHANGELOG.md` | `## [0.3.0] - <date>` entry. |

## Steps

- [x] **1. A database for every environment.** `compose.yaml`, `db/local-init.sql`, `.env.example`, the `postgres` dependency, `db/db.mjs` with an empty `db/migrations/`, the scripts, the Vitest settings and global setup, the CI service, and `vercel.json`. `db/db.test.mjs` proves `reset` refuses a non-local address. Nothing in the store uses the database yet. (R2)
- [x] **2. Store tables and the starting catalog.** Migrations 0001 and 0002. `src/lib/db.ts` with the client only, and `src/lib/db.test.ts` for the counts, SKUs, stock exceptions, empty fields, refusals and `Nước suối tinh khiết`'s pack order. (R1, R3, R23)
- [x] **3. Pages read the catalog from the database.** `getCatalog`. The reworked `src/data/catalog.ts` (data removed, look by slug with fallbacks). `stockLevel` and `STOCK_TEXT` in `store.ts`. `WhenReady` (for now with an empty fallback). The catalog routes, views, footer and sidebar read the catalog. Tiles and the product page show each pack's stock state.
  - The cart stays in localStorage for this step only, keyed by pack id and resolved against the layout's catalog. Step 6 replaces it.
  - Unit tests move to the fixture. Browser tests read catalog facts from the test database. The `database` Playwright project and `e2e/database.spec.ts` start here with the R4, R5, R24, R25, R26 and R27 cases.

  (R3, R4, R5, R23, R24, R25, R26, R27)
- [x] **4. Skeletons, error page and the 10-second limit.** `Skeletons.tsx` page shapes passed to every `WhenReady`. `LoadError` and `error.tsx`. `withTimeout` on every read. `e2e/db-proxy.mjs`, the second web server and `e2e/loading.spec.ts`. Axe and width checks for the error page and the skeletons. The `noindex` tag on the error page, fast and slow. (R15, R18, R31 for pages, R32, R33)
- [x] **5. Product images from the database.** `ProductImage` trusted hosts and load-error fallback. Unit tests, plus `database.spec.ts` cases that set an image address and serve or fail it with Playwright's request routing (no real image host is contacted). `TRUSTED_IMAGE_HOSTS` starts empty, so only paths on the site are trusted, and the browser tests serve photos from a site path. David chose this on 2026-11-30, since the production host isn't recorded in the repo. The admin feature adds its image storage host. (R20, R21, R22)
- [x] **6. The cart moves to the server.** `carts.ts`, `actions.ts` (`loadCart`, `changeCart`), the cookie, the `CartProvider` rewrite with `useOptimistic`, `CartNotice`, removal of the old cart key (the old orders key goes in step 8, since checkout keeps orders in the browser until then), cart-part skeletons, and the drawer's false empty state fixed. Browser tests seed carts through the database. (R8, R9, R13 for browser storage, R16, R18, R25 for carts, R31 for cart parts, nextjs-migration R7)
- [x] **7. A cart line never holds more than the pack has.** `QuantityStepper` `max`, the R6 message on tiles, the product page, the drawer, the panel and the cart page, and the product page's quantity cap. (R6)
- [x] **8. Orders are placed and read on the server.**
  - `checkout.ts` (moved checks and problem text), `orders.ts`, and the `placeOrder` action.
  - Checkout's pending state, problems, fresh lines, failure message and demo note, plus the footer's demo note.
  - The `/order/[code]` route with its own not-found page and R30's sentence, and `OrderConfirmation` taking the order as a prop.
  - `CartProvider` removes `thy-store.orders` from the browser on start-up (R13), moved here from step 6.
  - Unit tests for totals from the server, prices and stock under concurrency, 1,000 unique numbers and copied lines. Browser tests for checkout problems, focus, double press, failure, cross-browser links, 404s, the slow not found page with 200, and the `noindex` tag on not found pages.

  (R7, R10, R11, R12, R13 for old links, R14, R17, R18, R25 at checkout, R28, R29, R30, R33 for not found pages, R34)
- [x] **9. Whole-store checks.** `src/source.test.ts` (R3). `PAGES` with the real order link and an old one. The console checks with an empty cart and with a cart and order, no `trình duyệt này` on any page in `PAGES`, the axe and width checks for every new message, and the original browser tests unchanged except where this spec changes a requirement. (R3, R18, R19, R34)
- [x] **10. Docs.** Update `docs/architecture.md` (every section listed under Files), `CLAUDE.md`, the note on decision 0007, `README.md`, `CHANGELOG.md` and the version (`0.3.0`). (all)
- [x] **11. Launch (David, on Vercel and Neon).** Add Neon to the Vercel project from the Marketplace on the Free plan, with preview branching on. Deploy. The build migrates the production database to the starting catalog. Check the R1 acceptance criterion on the deployment and on the billing page. Make sure no `.env.local` anywhere holds the production address. (R1, R2)

## Tests

| Req | Proved by |
|---|---|
| R1 | `db.test.ts`: every table exists after migration. `/verify` on production: the deployment's `DATABASE_URL` is the Neon one, and the Vercel and Neon billing pages show no charge (manual, step 11). |
| R2 | `db/db.test.mjs`: `reset` refuses a non-local address. CI runs every test against its own service container from empty. The Vitest and Playwright configs point at `TEST_DATABASE_URL` only. Pointing `DATABASE_URL` at a fresh local database and running `pnpm db:migrate && pnpm check` passes with no code change (`/verify`). |
| R3 | `db.test.ts`: 3, 12, 24 and 32 rows, every pack active and sold `each`, SKUs unique with `nuoc-suoi-tinh-khiet-chai-500ml`, stock 100/5/0, empty brand, barcode, image and attributes, and the appendix check on `getCatalog()`. `src/source.test.ts`: no category or product name, or product description, in `src/` apart from the store's own description. The existing browser tests pass on every page in `PAGES`. |
| R4 | `database.spec.ts`: a price set to 6.000 ₫ shows on the product page and in search after a reload. Stock 0 shows `Hết hàng` and disables the add button on home. A renamed `Nước uống` shows in the header and on its page. A 25th product shows on `Nước uống`, in search and at `/p/<slug>`. |
| R5 | `store.test.ts`: `stockLevel` at 11, 10, 1 and 0. `ProductTile.test.tsx`: the first pack's state. `database.spec.ts`: `Chai 500 ml` at 0 and `Thùng 24 chai` at 50, choosing `Thùng 24 chai` shows no note and adds. Ordering one leaves 49 and 0. The existing `Sắp hết hàng` and `Hết hàng` product-page tests. |
| R6 | `database.spec.ts`: stock 5, add then + four times gives 5, + disabled and the message shown, while `Lốc 6 chai` still adds. 3 in the cart caps the product page at 2. `carts.test.ts`: `setLine` caps at stock and at 99. The existing 99 test. |
| R7 | `orders.test.ts`: one `Lốc 6 chai` from 30 leaves 29. A cart of 3 against stock 2 saves nothing, changes nothing and reports `chỉ còn 2`. Two parallel orders for the last pack: exactly one saved, stock 0. `database.spec.ts`: the shortfall message at checkout with focus on it, and the cart unchanged. |
| R8 | `carts.test.ts`: a line for a deleted product or an unsellable pack is dropped on read. `database.spec.ts`: a cart survives closing and reopening the context (same cookie), a second context starts empty, and a product deleted from the database leaves the cart page. |
| R9 | `cart.test.tsx`: the old cart is sent once, then `thy-store.cart` is removed. `carts.test.ts`: `moveOldCart` keeps `p09`/`chai-500ml`, drops an unknown product and cuts to stock. `database.spec.ts`: the R9 acceptance criterion end to end, including stock 2 → line of 2, and a reload adds nothing. |
| R10 | `orders.test.ts`: the saved order has the details, lines, totals and time, and the cart is empty. A request with a 1 ₫ line price saves nothing at 1 ₫. The retry saves at the catalog price. |
| R11 | `orders.test.ts`: numbers match `THY-\d{6}`, and 1,000 orders placed in the test are all different. |
| R12 | `checkout.spec.ts`: the link opened in a second context with no cookies shows name, phone, address, lines and totals, the link has no `THY-`, and one changed character shows not found. `orders.test.ts`: the code is 22 base64url characters. |
| R13 | `cart.test.tsx`: `thy-store.orders` is removed on load. `database.spec.ts`: with `THY-123456` saved in the browser, it's gone after the visit, the database has no such order, `/order/THY-123456` says not found, and storage holds neither key afterwards. |
| R14 | `checkout.spec.ts`: checkout shows R14's exact demo note, and the page doesn't contain `trình duyệt này`. |
| R15 | `loading.spec.ts`: proxy down → home, category and product pages show the message, header, footer and `Thử lại`, with status 5xx. Proxy up, `Thử lại` loads the page. Proxy delaying 2 s then dropping → home shows the skeleton, then the error page with header, footer and `Thử lại`, with status 200. Keyboard reaches `Thử lại` with the focus ring, and Enter reloads. |
| R16 | `cart.test.tsx`: a failed `changeCart` reverts and sets the notice. `database.spec.ts` (Playwright aborts the action request): `Thêm` briefly shows the stepper, then goes back, the count is unchanged and the message shows. At 390 px it doesn't overlap the cart bar's box, and focus stays on the control. |
| R17 | `checkout.spec.ts`: with the action request delayed, the button reads `Đang đặt hàng…` and a second press saves no second order (the database count is checked). With it aborted, the form keeps every value, the cart keeps its lines, and `Chưa đặt được đơn hàng. Vui lòng thử lại.` shows. |
| R18 | `quality.spec.ts`, `database.spec.ts`, `loading.spec.ts`: each new message, the error page and the skeletons pass axe and fit 390 px and 1366 px. Messages sit in live regions. Focus stays put for R16 and moves to the first checkout problem for R7, R25 and R29. |
| R19 | `server.spec.ts` console checks on every page in `PAGES`, with an empty cart and with a cart and an order (the 404 report for the old order link allowed). The pre-existing suites pass with only the changed-requirement checks updated. |
| R20 | `ProductImage.test.tsx`: an empty image shows the placeholder, and a trusted address renders the photo. `database.spec.ts`: an image set on the trusted host (served by request routing) shows on the product page, home tile and cart line, and emptied again shows the placeholder. |
| R21 | `ProductImage.test.tsx`: an untrusted host renders no `<img>`, and the same address with its host added to the list renders it. `database.spec.ts`: no request reaches the untrusted host. |
| R22 | `ProductImage.test.tsx`: an error event swaps in the placeholder. `database.spec.ts`: trusted host answering 404, and aborted → placeholder at the image's size, no `<img>` left, and no console problem apart from the failed request, on home, the product page, the drawer and the cart page. |
| R23 | `db.test.ts`: duplicate SKU, product with no category and pack with no product are refused. The pack order is `Chai 500 ml`, `Lốc 6 chai`, `Thùng 24 chai`, and the tile shows and adds `Chai 500 ml` (`ProductTile.test.tsx`). |
| R24 | `catalog.test.ts`: an unknown slug gets the neutral look and generic icon. `database.spec.ts`: a new subcategory under `Nước uống` shows, its product's placeholder has the drinks color and the generic icon, a new category's product gets the neutral color and the generic icon, and there are no console problems. `Nước suối` keeps its droplet and the drinks color. |
| R25 | `db.test.ts`: `getCatalog` hides inactive packs and packless products. `database.spec.ts`: an inactive `Thùng 24 chai` is gone from the pack choice and deals, dropped from the cart page, and reported as `không còn bán` at checkout with focus. All packs inactive → the product is nowhere and its page is not found. |
| R26 | `db.test.ts` and `database.spec.ts`: a pack sold by weight is missing from the pack choice and can't be added or ordered. |
| R27 | `database.spec.ts`: brand, barcode and attributes set → the product page, tile and cart text are identical to before. |
| R28 | `orders.test.ts` and `database.spec.ts`: after a price change, a rename and deactivation, the confirmation still shows the old name, label and 5.000 ₫. |
| R29 | `orders.test.ts`: price up, price down and deal ended each save nothing, change no stock and report `giá mới … (trước đây …)`. A price problem and a stock problem are reported together. `database.spec.ts`: the checkout message, focus, updated lines and totals, and the second press saves at 6.000 ₫. |
| R30 | `server.spec.ts`: `/order/<random>` and `/order/THY-123456` answer 404 with the heading and R30's sentence and no `trình duyệt`, and a real link answers 200. `loading.spec.ts` (proxy delay 2 s): `/order/<random>` shows the order skeleton, then the same not found content, with status 200. |
| R31 | `loading.spec.ts` (proxy delay 2 s): header, footer and home skeleton tiles arrive together, in the same columns as the real tiles at 390 px and 1366 px, axe clean, replaced without the header or footer moving. Link to `Nước uống` shows the category skeleton. Product, cart, checkout and order pages each show their own shape. Cart count, panel (1280 px) and bar (390 px) show skeletons, never `0` or `Giỏ hàng đang trống.`. With a 100 ms delay, no skeleton ever appears, and the first HTML already holds the products. One `Đang tải…` status, Tab skips the blocks, and reduced motion stops the pulse. |
| R32 | `loading.spec.ts`: proxy holding every query → the product skeleton shows, then after 10 s the error page and `Thử lại` replace it, with status 200. |
| R33 | `loading.spec.ts`: proxy down, and proxy delaying 2 s then dropping → the error page's `<head>` has the `noindex` robots tag. `server.spec.ts`: an unknown address, product, category and order link have it too, and a normal product page doesn't. |
| R34 | `server.spec.ts`: the footer shows R34's exact note. Step 9's page-list check: no page in `PAGES` contains `trình duyệt này`, with an empty cart and with a cart and an order. |

## Risks

- **Slow error and not found pages answer 200 (decision 0010, R15, R30, R32).** A crawler that doesn't run the page's code sees a slow error page as a normal 200 page with no `noindex` tag. Accepted for the demo. A failure after the skeleton also writes a React error to the console, which R19 allows, since R19 covers a working service only.
- **Wording.** Thy confirmed the spec's messages. David chose the three texts that mentioned the browser (R14, R30, R34), and Thy may reword them later. That changes only those strings and the tests that check them.
- **Promise handed from server to client (footer, sidebar).** It should arrive already resolved when the page didn't stream. If hydration then still suspends or mismatches, R19's console test catches it in step 3, and the fallback is to pass the resolved catalog from each route instead.
- **Layout parts show the catalog as of the last full load** (0010). A shopper moving between pages sees fresh page content but footer and sidebar counts from their first load. R4's acceptance criteria reload, so they pass. Accepted for the demo.
- **Cold starts.** Neon Free sleeps after 5 idle minutes. The first visit after that gets the skeleton path, and with it the 200 status from 0010.
- **Neon's pooled connection and postgres.js.** If prepared statements misbehave through the pooler, set `prepare: false` on the client. Migrations use the unpooled address.
- **Step 3's temporary cart.** For one step the cart stays in the browser, keyed by pack id, so a cart saved during that step is lost at step 6. That only affects development, since nothing ships between steps.
- **Shared test database.** The Vitest database files run one at a time, and the browser tests that change data run alone after the rest. A new browser test that changes data must go in `database.spec.ts`, or it will race the parallel tests. The rule goes in `e2e/db.ts`'s header comment.
- **Images that fail before start-up.** The mount check covers errors React missed. If a browser reports a broken image differently, R22's browser test catches it.
- **Vercel's build migrates.** A preview without its own Neon branch would migrate production. Preview branching must be on before the first preview deploy (step 11).
- **Personal data.** Orders now keep names, phones and addresses on Neon with no deletion. That's a stated non-goal, acceptable only for test data.
