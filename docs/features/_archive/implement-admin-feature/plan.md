# implement-admin-feature: plan

Spec: [spec.md](spec.md). Decisions: [0012](../../../decisions/0012-admin-sign-in-with-one-password.md) (sign-in), [0013](../../../decisions/0013-store-and-admin-layouts.md) (store and admin layouts), [0014](../../../decisions/0014-order-status-hidden-products-closed-store.md) (order status, hidden products, the closed store). All three accepted by David on 2026-12-23. The plan also follows [0009](../../../decisions/0009-store-tables.md) (tables), [0010](../../../decisions/0010-wait-300-ms-then-stream-page-data.md) (pages wait 300 ms, then stream) and [0011](../../../decisions/0011-product-origin-and-storage-columns.md) (origin and storage columns).

R14 was corrected on 2026-12-23 with David: an admin stock change works like a sale, so carts keep their quantity and checkout names the shortfall (integrate-real-service R7 unchanged).

## Approach

**Two frames.** The store's header, footer, cart and notice move from the root layout into `src/app/(store)/layout.tsx`, and every store route moves under `(store)/` with no address change. Admin pages live in `src/app/admin/` with their own frame (0013). A catch-all page under `(store)/` keeps unknown store addresses inside the store frame with a 404. Under `admin/(signed-in)/`, a second catch-all does the same for unknown admin addresses.

**Signing in (0012).**
- The password is the host setting `ADMIN_PASSWORD`. Signing in sets an HTTP-only `thy-admin` cookie holding the time it was issued and an HMAC of that time keyed with the password. It's valid for 7 days.
- `src/proxy.ts` sends a browser without a valid cookie from any `/admin` address to `/admin/sign-in?next=<address>`.
- `requireAdmin()` is the guard: it's the first call in every admin route file and every admin action, and it redirects to the sign-in page before anything is read or written.
- Sign-out deletes the cookie.
- `admin/layout.tsx` sets `robots: noindex` for every admin page.

**Tables (0014).** Migration `0004_admin.sql` adds `orders.status` (default `new`, which fills existing orders), `products.hidden`, and a one-row `store_state(open)`. "For sale" becomes: active, sold by the pack, and the product isn't hidden. It's written once as an SQL piece in `src/lib/db.ts`, and used by `getCatalog`, `readCart`, `setLine`, `moveOldCart` and `createOrder`, which today each repeat the first two conditions.

**The closed store (0014).**
- `isStoreOpen()` and `setStoreOpen(open)` sit in `db.ts`. The admin control sends the state its label names, so a stale tab sends what the store already is and nothing changes. It then shows the state the server returns (R42).
- The store layout renders `StoreClosedBanner` from the request's `isStoreOpen()` promise in its own `Suspense`, like the footer's catalog. Pages keep their content and status (R44).
- `changeCart` and `placeOrder` return `'closed'` without writing when the store is closed. `createOrder` reads `store_state … FOR SHARE` inside its transaction, so an order can't slip past a close.
- `loadCart` returns `{ lines, open }`. While the store is closed it doesn't move an old browser cart, and the browser keeps that cart until the store is open. `readCart` deletes lines no longer for sale only while the store is open. While it's closed it just leaves them out (R18 and R40 both hold).
- `CartProvider` gets `closedAt`: the address the shopper was on when a write was refused, captured before the request is sent, so `Mua ngay`'s move to checkout doesn't change it.
- `ClosedGate` (in the store layout) shows `Maintenance` in place of the whole frame while `closedAt` is set. `Tải lại` loads `closedAt` again. `Maintenance` reuses the header's logo, exported from `SiteChrome` as `StoreLogo`, and moves focus to its heading when it appears.

**Orders.**
- `orders.ts` gains `listOrders({ status, q, page })` (50 a page plus one to know whether there's an older page; search by number, or by phone with spaces ignored).
- `getOrderByNumber` shares its query with `getOrder` through one private reader, and `Order` gains `status`, `payment` and each line's `unitPrice`.
- `setOrderStatus(number, from, to)` runs one transaction. It updates `where status = from`, and when cancelling, adds each line's quantity back to its pack (`order_items` lines whose pack is gone have a null pack and add nothing). It returns the order as it now is, plus `stale` when nothing matched (R29). Allowed moves come from `nextStatus` in `store.ts`, and the server refuses any other.
- Order URLs use the number: `/admin/orders/THY-100001`. Filter, search and page are a plain GET form and links, so they live in the address (R26).
- The confirmation shows the status label beside the number, and the delivery promise only for `new` and `confirmed`.

**Products, packs, categories.**
- `src/lib/products.ts` and `src/lib/categories.ts` are the one place each table is written for admin. Reads return every row, hidden and inactive included, for the admin pages only.
- Form checks are pure functions in `src/lib/admin-forms.ts`: required fields, R11's number rules and the slug rule. Prices and stock accept `9.000` or `9 000`, and size accepts `1,5` or `1.5`. The server actions run them and return `{ errors }` keyed by field. The browser runs none of them. It only uses `slugify` to fill a new product's or category's slug from its name.
- Uniqueness (slug, SKU) is left to the existing `UNIQUE` constraints. A violation, Postgres code `23505`, is turned into that field's error.
- Order changes (packs, categories within a parent, products' popularity place) all go through one helper, `setPositions(tx, table, ids)` in `db.ts`. The caller first checks that `ids` is exactly the current set in that scope, otherwise it refuses as stale.
  - Packs and categories reorder with `Lên`/`Xuống` buttons that save at once and keep focus on the moved row's button (R35: no dragging).
  - A product's place is a number in its form (R7). Saving moves it there and renumbers the rest.
- The two-level rule (R22) is checked in code, as 0009 left it: a product's category must have a parent, a subcategory's parent must have none, and a store category can't be given a parent.
- Deleting a category runs one `delete … where not exists (children) and not exists (products)`. The page already knows the counts, so the control says what has to move first instead of offering the delete (R23).
- Each product row is marked `Không bán` when it has no pack for sale, by the same rule the store uses.

**Admin pages.**
- Route files follow 0010: `requireAdmin()`, then `WhenReady` with a skeleton, then one view from `src/views/admin/`. The views are client components.
- Product, pack and category forms are separate pages (`…/new`, `…/[id]`), one form each, so each works on a 412 px phone.
- Saving shows `Đang lưu…` while the request is out, then `Đã lưu.` or the field errors with focus on the first, or `Không lưu được. Vui lòng thử lại.` with what was typed kept (R15, R16). This runs in one hook beside its three forms.
- Confirmations use shadcn's `AlertDialog` (Radix; `@radix-ui/react-alert-dialog` 1.2.1 is already inside the installed `radix-ui` package, checked 2026-12-23), which takes focus, closes with `Esc` and returns focus (R35).

**Reused, not rewritten:**
- `WhenReady`, the `Skeletons.tsx` block, `LoadError` (for the admin error page), the shadcn kit and `src/index.css` tokens. UI work follows the `storefront-ui` skill.
- `fold` from `search.ts` (exported, for the product name search and `slugify`) and `formatPrice`, `stockLevel` and `STOCK_TEXT` from `store.ts`.
- Checkout's `Field` and `ErrorText`, moved to `src/components/FormField.tsx` now that the admin forms are their second user.
- `OrderTotals` on the admin order page, and the existing `withTimeout` and `sql`.

**New abstractions, each with a reason:**
- `forSale` (one rule, five queries)
- `setPositions` (three kinds of reorder)
- `requireAdmin` (every admin entry point)
- the save hook, `MoveButtons` and `ConfirmButton` (three, three and two callers)
- `ClosedGate` (the store frame can't render the maintenance page from a server layout)

## Files

### Database, settings and tooling

| File | Change |
|---|---|
| `db/migrations/0004_admin.sql` | New. `orders.status` with its check and default `new`, `products.hidden`, and the `store_state` table with its one row (0014). |
| `.env.example` | Add `ADMIN_PASSWORD=` with a note that production's lives only in Vercel's settings. |
| `vitest.config.ts` | `ADMIN_PASSWORD` in `test.env`, from a constant in `db/db.mjs` beside `TEST_DATABASE_URL`, so both test runners share it. |
| `playwright.config.ts` | `ADMIN_PASSWORD` in the store server's `env`. No project change: `admin-database.spec.ts` and `maintenance-database.spec.ts` already match the `database` project's pattern. |
| `db/db.mjs` | Export `TEST_ADMIN_PASSWORD`. |
| `package.json` | Version `0.4.0` in the docs step. No new dependency. |

### Server code (`src/lib/`, `src/proxy.ts`)

| File | Change |
|---|---|
| `src/lib/db.ts` | `forSale()` SQL piece. `getCatalog` uses it, so hidden products leave the store. `isStoreOpen()`, `setStoreOpen(open)`. `setPositions(tx, table, ids)`. |
| `src/lib/carts.ts` | `readCart`, `setLine` and `moveOldCart` use `forSale()`. `readCart` deletes unsellable lines only while the store is open, and always leaves them out of what it returns. |
| `src/lib/orders.ts` | `createOrder` locks `store_state` for share and returns `'closed'` when it's closed, and uses `forSale()`. `Order` gains `status`, `payment` and `unitPrice`. New `getOrderByNumber`, `listOrders`, `setOrderStatus`. |
| `src/lib/actions.ts` | `changeCart` and `placeOrder` return `'closed'` while the store is closed. `loadCart` returns `{ lines, open }` and moves an old cart only while the store is open. |
| `src/lib/store.ts` | `ORDER_STATUS` labels, `OPEN_STATUSES`, `nextStatus`, `keepsDeliveryPromise`, `PAYMENT_TEXT` (now used by two pages), `formatOrderTime` (Vietnam time, `14/12/2026 09:05`, built from `formatToParts` so server and browser agree). |
| `src/lib/search.ts` | Export `fold`. |
| `src/lib/admin-session.ts` | New. Making and checking the signed cookie, `isAdmin()`, `requireAdmin()` (0012). Needed by the proxy, the admin route files and the admin actions. |
| `src/lib/admin-forms.ts` | New, safe for the browser. Form types, `slugify`, the slug rule, `checkProduct`, `checkPack`, `checkCategory`, number parsing. Pure, so the rules are unit-tested without a database. |
| `src/lib/products.ts` | New. `listProducts` (hidden included, with subcategory, pack count, total stock and for-sale), `getProductForAdmin`, `saveProduct`, `setProductHidden`, `getPackForAdmin`, `savePack`, `orderPacks`. The one place products and packs are written. |
| `src/lib/categories.ts` | New. `listCategories` (with product counts, hidden included), `getCategoryForAdmin`, `saveCategory`, `orderCategories`, `deleteCategory`. The one place categories are written. |
| `src/lib/admin-actions.ts` | New, `'use server'`. `signIn`, `signOut`, `changeStoreOpen`, `saveProductForm`, `hideProduct`, `savePackForm`, `movePack`, `saveCategoryForm`, `moveCategory`, `removeCategory`, `moveOrder`. Each calls `requireAdmin()` first (apart from `signIn`), checks its input, and calls the functions above. |
| `src/proxy.ts` | New. Redirects `/admin/*` except `/admin/sign-in` to sign-in with `next` when the cookie isn't valid. |

### Routes (`src/app/`)

| File | Change |
|---|---|
| `src/app/layout.tsx` | Keeps only `<html>`, `<body>`, metadata, viewport and the stylesheet (0013). |
| `src/app/(store)/layout.tsx` | New, with the frame moved from the root layout, plus `StoreClosedBanner` and `ClosedGate`. |
| `src/app/(shop)/`, `cart/`, `checkout/`, `order/`, `p/`, `error.tsx`, `not-found.tsx` | Moved under `src/app/(store)/` with `git mv`, unchanged. |
| `src/app/(store)/[...missing]/page.tsx` | New. Calls `notFound()`, so unknown addresses keep the store frame (0013). |
| `src/app/admin/layout.tsx` | New. `robots: { index: false, follow: false }` and the admin title (R5). |
| `src/app/admin/sign-in/page.tsx` | New. The sign-in page, outside the admin frame. |
| `src/app/admin/(signed-in)/layout.tsx` | New. `requireAdmin()`, then `AdminChrome` with the store's state. |
| `src/app/admin/(signed-in)/page.tsx` | New. Re-exports the orders page (R1). |
| `src/app/admin/(signed-in)/orders/page.tsx`, `orders/[number]/page.tsx` | New. |
| `src/app/admin/(signed-in)/products/page.tsx`, `products/new/page.tsx`, `products/[id]/page.tsx`, `products/[id]/packs/new/page.tsx`, `products/[id]/packs/[packId]/page.tsx` | New. |
| `src/app/admin/(signed-in)/categories/page.tsx`, `categories/new/page.tsx`, `categories/[id]/page.tsx` | New. |
| `src/app/admin/(signed-in)/not-found.tsx`, `error.tsx`, `[...missing]/page.tsx` | New. The admin not found page (link back to `/admin`), and `LoadError` with the `noindex` tag, as the store's `error.tsx` does. |

### Components and views

| File | Change |
|---|---|
| `src/components/FormField.tsx` | New: `Field` and `ErrorText` moved out of `Checkout.tsx`, now that they have a second user. `Field` gains `inputMode`. |
| `src/components/SiteChrome.tsx` | Export the header's logo as `StoreLogo`. Add `StoreClosedBanner` (takes the open-state promise and renders nothing while the store is open). |
| `src/components/Skeletons.tsx` | `AdminListSkeleton` and `AdminFormSkeleton`, built from the existing block. |
| `src/components/ui/alert-dialog.tsx` | New, from the shadcn CLI. No new package. |
| `src/components/admin/AdminChrome.tsx` | New. Skip link, navigation (`Đơn hàng`, `Sản phẩm`, `Danh mục`), the store control and closed banner (R37), `Đăng xuất`, and `<main>`. |
| `src/components/admin/AdminControls.tsx` | New. `useSave` and its message (three forms), `MoveButtons` (packs, categories, subcategories), `ConfirmButton` (cancelling an order, deleting a category). |
| `src/store/cart.tsx` | `closedAt` and `storeClosed(from)`. A `'closed'` answer from `changeCart` keeps the last confirmed cart and sets `closedAt`. `loadCart`'s new shape: the old browser cart is removed only when `open`. |
| `src/test/cart-server.ts` | `loadCart`'s new shape, and a switch that makes the stand-in answer `'closed'`. |
| `src/views/Maintenance.tsx` | New. `Maintenance` (logo, `Cửa hàng đang cập nhật`, `Vui lòng quay lại sau ít phút.`, `Tải lại`) and `ClosedGate`. |
| `src/views/Checkout.tsx` | Imports `Field` from `FormField.tsx`. A `'closed'` answer from `placeOrder` calls `storeClosed`. |
| `src/views/OrderConfirmation.tsx` | Status label beside the number, the promise only while `keepsDeliveryPromise`, and `PAYMENT_TEXT`. |
| `src/views/admin/SignIn.tsx` | New. Password field, `Sai mật khẩu.` in a live region, which empties the field and puts focus back in it. |
| `src/views/admin/Orders.tsx`, `Order.tsx` | New. List with filter, search, paging and empty states. Order detail with the step-forward and cancel controls and the stale message. |
| `src/views/admin/Products.tsx`, `Product.tsx`, `Pack.tsx` | New. List with filters and search. The product form with hide/show and its pack list (`Ngừng bán`, `Lên`/`Xuống`). The pack form. |
| `src/views/admin/Categories.tsx`, `Category.tsx` | New. The tree with counts, reorder and delete. The category form. |
| `src/views/admin/NotFound.tsx` | New. Admin not found, linking to `/admin`. |

### Tests

| File | Change |
|---|---|
| `src/lib/admin-session.test.ts` | New. Valid cookie, 7 days later, wrong signature, changed password, no password set. |
| `src/lib/admin-forms.test.ts` | New. `slugify`, the slug rule, every R11 case and the accepted number forms, the required fields. |
| `src/lib/products.test.ts`, `src/lib/categories.test.ts` | New, against `storefront_test`. |
| `src/lib/admin-actions.test.ts` | New. With `next/headers` cookies stubbed: every action without a valid cookie redirects and leaves the database unchanged (R4, R37). |
| `src/lib/actions.test.ts` | New. With the store closed: `changeCart` and `placeOrder` return `'closed'` and change nothing, and `loadCart` doesn't move an old cart (R40). |
| `src/lib/orders.test.ts`, `carts.test.ts`, `db.test.ts`, `store.test.ts` | Add the cases in **Tests** below. |
| `src/store/cart.test.tsx` | `'closed'` from `changeCart` sets `closedAt` to the address before the change, and `loadCart` with `open: false` keeps the old browser cart. |
| `e2e/admin.ts` | New. `signIn(page)`, `ADMIN_PAGES`, `ADMIN_SIZES` (412 × 915 and 1280 × 800). |
| `e2e/seed.ts`, `e2e/global-setup.ts` | The seeded order gains an email and a note, for R27. It's still inserted without a status, as orders were before this feature (R25). |
| `e2e/accessible.ts` | `expectAccessibleAtBothWidths` takes optional sizes. The default stays 390/1366 for existing callers. |
| `e2e/admin.spec.ts` | New, read-only, desktop and phone projects. |
| `e2e/admin-database.spec.ts` | New, `database` project, reset before each test. |
| `e2e/maintenance-database.spec.ts` | New, `database` project, reset before each test, so each starts with the store open. |
| `e2e/db.ts` | Header comment: closing the store or any admin save goes in a `*database.spec.ts`. A `setStoreOpen` helper. |

### Docs

| File | Change |
|---|---|
| `docs/architecture.md` | These sections become untrue or incomplete, so they're updated in the last code step: **Purpose** (admin pages, closing the store). **Components**: Root layout (now only the document), Routes (`(store)/`, `admin/`, catch-alls), Pages (admin views, `Maintenance`), Database (`forSale`, hidden products, `store_state`, `setPositions`, migration 0004), Carts (hidden, no deletes while closed), Orders (status, list, status changes, closed check), Server actions (admin actions, `'closed'`, `loadCart`'s shape, no longer "the only way"), Cart store (`closedAt`), Store rules (statuses, time format), Site components (`FormField`, banner), plus new rows for admin sign-in (`proxy.ts`, `admin-session.ts`) and admin data (`products.ts`, `categories.ts`). **Data flow**: admin reads and writes, closing the store, order status on the confirmation, and "the browser keeps nothing but the shopper's cookie" (plus the admin cookie). **Conventions**: `ADMIN_PASSWORD` in Running and Testing, and the `*database.spec.ts` rule. |
| `README.md` | Setting `ADMIN_PASSWORD` locally and on Vercel, and the `/admin` address. |
| `CHANGELOG.md` | `0.4.0` entry. |
| `docs/features/INDEX.md` | Status as the feature moves. |

## Steps

- [x] **1. Store and admin get their own frames.** Do the root layout split, the `git mv` of every store route into `(store)/` and the `(store)/[...missing]` catch-all (0013). Check at the start that `next build` and `server.spec.ts` give `/khong-co-trang-nay`, `/c/khong-co` and `/p/khong-co` a 404 with the header, the footer and `noindex`. If the catch-all changes any of that, fall back to two root layouts and record why in 0013. The whole existing suite passes with no test changed. *(Done with the fallback: the catch-all sent an empty error shell. See 0013's update: `(store)/layout.tsx` and `admin/layout.tsx` are root layouts, `global-not-found.tsx` draws the store's not found page, and there's no `src/app/layout.tsx` or `(store)/[...missing]`.)* (Groundwork for R1, R5, R38. Keeps every shipped requirement.)
- [x] **2. Tables, the for-sale rule and the order's status for shoppers.** Migration 0004. `forSale()` in the five queries. Status rules and `PAYMENT_TEXT` in `store.ts`. `getOrder` returns the status, and `OrderConfirmation` shows it with the promise only for `Mới`/`Đã xác nhận`. Tests set `hidden` and `status` straight in the database. (R18 in the store, R25, R30, R31)
- [x] **3. Signing in.**
  - `admin-session.ts`, `proxy.ts`, `admin/layout.tsx` (`noindex`), the sign-in page, `signIn` and `signOut`, and `ADMIN_PASSWORD` in the configs and `.env.example`.
  - `(signed-in)/layout.tsx` with `AdminChrome`'s navigation and `Đăng xuất`. Until step 6, `/admin` shows only the `Đơn hàng` heading.
  - The admin not found, error and catch-all pages.
  - `Field` moves to `FormField.tsx`, and the checkout tests pass unchanged.

  (R1 except the orders list, R2, R3, R4 for pages, R5, R32 for not found)
- [x] **4. Closing and reopening the store.** `isStoreOpen`/`setStoreOpen`, `changeStoreOpen`, the control and closed banner in `AdminChrome`, and `StoreClosedBanner` in the store layout. (R37, R38, R39, R42, R44)
- [x] **5. Shopper writes refused while closed.** `'closed'` from `changeCart` and `placeOrder` (with the lock in `createOrder`). `loadCart`'s `{ lines, open }`. `readCart` writes nothing while closed. `closedAt` in `CartProvider`. `ClosedGate`, `Maintenance`, `StoreLogo`, and the checkout's closed answer. (R40, R43)
- [x] **6. Orders.** `listOrders`, `getOrderByNumber`, `setOrderStatus` and `moveOrder`. The orders and order pages, `/admin` as the open-orders list, `AdminListSkeleton`, `ConfirmButton` and `alert-dialog.tsx`. *(The order page reuses the confirmation's `OrderSkeleton`, since it has the same shape. The admin loading tests sit in `loading.spec.ts` beside its slow and unreachable database helpers. `proxy.ts` now lets a button's request to the server through, so an action from a page whose sign-in has ended reaches `requireAdmin()` and goes to sign in, instead of failing on the sign-in page.)* (R1, R26, R27, R28, R29, R30, R32 for admin pages, R33 for orders)
- [x] **7. Products.** `listProducts`, `getProductForAdmin`, `saveProduct`, `setProductHidden`, their actions, `admin-forms.ts` (product and slug rules, `slugify`), `fold` exported, `useSave`, `AdminFormSkeleton`, and the products list and product form pages. *(`setPositions` came in here, since a product's place needs it. The R15 and R16 save tests sit in `loading.spec.ts` beside its db-proxy helpers, as step 6's loading tests do.)* (R6, R7, R8, R9, R13 for product fields, R15, R16, R17, R18 from the admin pages, R33 for products)
- [x] **8. Packs.** `getPackForAdmin`, `savePack`, `orderPacks`, `setPositions`, `checkPack`, `MoveButtons`, the pack list on the product page and the pack form. *(The pack list is read by its own `listPacks`, beside `getProductForAdmin`. For sale is a checkbox on the pack form. At either end of a list, `Lên` or `Xuống` stays focusable but does nothing, so focus stays on a row's button when the row reaches the end.)* (R10, R11, R12, R13 for pack fields, R14, R19)
- [x] **9. Categories.** `categories.ts`, its actions, `checkCategory`, and the categories and category form pages, with delete and its confirmation. *(A new category's form says whether it's a subcategory (`/admin/categories/new?parent=…`), so one saved without a parent is refused rather than added as a store category. An existing category's kind comes from the database. The list check `sameIds` and the slug-taken check `isTaken` moved into `db.ts`, and `SaveResult` into `admin-forms.ts`, now that each has two users. `ConfirmButton` takes its cancel label (`Không` for orders, `Hủy` here). On the product and category forms, a new slug stops following the name once saved, since it's then the store's address.)* (R20, R21, R22, R23, R24, R33 for categories)
- [x] **10. Whole-admin checks.**
  - `ADMIN_PAGES`: every admin page and the sign-in page at 412 and 1280 px, checked for no sideways scroll, axe, no console errors and `noindex`.
  - No store page in `PAGES` links to `/admin`.
  - The keyboard-only path in R35's acceptance criterion.
  - Every admin form and the order controls with the store closed.

  *(The sweep replaced the old R5 test in `admin.spec.ts`, and the R4 signed-out test there now runs over every page in `ADMIN_PAGES`. The keyboard path is in `admin-database.spec.ts` and the closed-store test in `maintenance-database.spec.ts`, since both change data.)* (R4 sweep, R5, R34, R35, R36, R41)
- [x] **11. Docs.** Update `docs/architecture.md` (every section listed under Files), `README.md`, `CHANGELOG.md` and the version (`0.4.0`). (all)
- [ ] **12. Launch (David, on Vercel).** Set a long `ADMIN_PASSWORD` for production and previews in Vercel's settings, then deploy. The build applies migration 0004. Sign in on the deployment, close and reopen the store once, and check that a wrong password says `Sai mật khẩu.`. (R2)

## Tests

`admin.spec.ts` runs in both browser projects and changes nothing. `admin-database.spec.ts` and `maintenance-database.spec.ts` run in the `database` project. Sizes are 412 × 915 and 1280 × 800 throughout.

| Req | Proved by |
|---|---|
| R1 | `admin.spec.ts`: signed out, `/admin/orders` → sign-in page. After signing in, the address is `/admin/orders`. `/admin` shows the list with the open-orders filter. A `next` that isn't an `/admin` path sends Thy to `/admin`. |
| R2 | `admin-session.test.ts`: a valid cookie passes, one issued 7 days and a second ago fails, an altered signature fails, a cookie made under another password fails, and with no password set nothing passes and `signIn` refuses every password. `admin.spec.ts`: a wrong password shows `Sai mật khẩu.`, the field is empty and focused, and there's no `thy-admin` cookie. The right one sets a cookie with a 7-day expiry that survives a new page in the same context. |
| R3 | `admin.spec.ts`: `Đăng xuất`, then `/admin` → sign-in page. |
| R4 | `admin-actions.test.ts`: every admin action without a cookie, or with an expired one, redirects and the tables are unchanged. `admin.spec.ts`: a signed-out `request.get` of `/admin/orders`, and the same with the `RSC: 1` header, contains no order number or phone. `admin-database.spec.ts`: sign in, open a pack, clear cookies, save → sign-in page and the pack unchanged. |
| R5 | `admin.spec.ts`: every page in `ADMIN_PAGES` and the sign-in page has `<meta name="robots" content="noindex…">`, and no page in `PAGES` has a link whose address starts with `/admin`. |
| R6 | `products.test.ts`: 24 rows in popularity order with subcategory, pack count and total stock, and hidden ones included and marked, plus `Không bán` for a product with no active pack. `admin.spec.ts`: all 24 listed, `nuoc suoi` finds `Nước suối tinh khiết`, and the `Nước uống` filter shows only its products. `admin-database.spec.ts`: hiding `Dầu gội` marks it `Đã ẩn` and keeps it listed. |
| R7 | `admin-forms.test.ts`: no name, slug or subcategory → each field's error. `products.test.ts`: place 3 moves the product there and renumbers the rest. `admin-database.spec.ts`: add `Trà ô long` in `Trà` with a pack, and it shows on `/c/nuoc-uong` under `Trà`. Saving with no name is refused with the name field's message focused. |
| R8 | `admin-forms.test.ts`: `slugify('Nước suối tinh khiết')` is `nuoc-suoi-tinh-khiet` (and `đ` becomes `d`). `Nuoc Suoi!`, `-a`, `a--b` and `A` are refused. `products.test.ts`: another product's slug → slug error. `admin-database.spec.ts`: typing the name fills the slug, and `Nuoc Suoi!` and a taken slug are refused at the slug field. |
| R9 | `admin-database.spec.ts`: slug → `nuoc-suoi`. `/p/nuoc-suoi` shows the product, `/p/nuoc-suoi-tinh-khiet` is not found, and the seeded order with that product still shows its line. |
| R10 | `admin.spec.ts`: `Nước suối tinh khiết`'s page lists `Chai 500 ml`, `Lốc 6 chai`, `Thùng 24 chai`, with an inactive pack marked `Ngừng bán` (`admin-database.spec.ts`). `admin-database.spec.ts`: add `Chai 1,5 lít`, 1500 ml, 9.000 ₫, stock 20, SKU `NS-1500`, and it shows in the store's pack choice. |
| R11 | `admin-forms.test.ts`: price `0`, `1.5` and `abc`, deal equal to and above the price, stock `-1`, size `0`, and the accepted `9.000`, `9 000`, `1,5`. `products.test.ts`: a taken SKU → SKU error. `admin-database.spec.ts`: each refused at its field, and the pack unchanged in the database. |
| R12 | `products.test.ts`: `orderPacks` with a stale id set is refused. `admin-database.spec.ts`: moving `Lốc 6 chai` to the top makes the home tile show and add `Lốc 6 chai`. |
| R13 | `admin-database.spec.ts`: deal 4.000 ₫ on `Chai 500 ml` → the product page shows 4.000 ₫ with 5.000 ₫ struck through, and the product is on `/deals`. A new description shows on the next load. |
| R14 | `admin-database.spec.ts`: stock 0 → `Hết hàng`. Stock 3 with a cart of 5 → the cart still holds 5 after a reload, and placing the order saves nothing and shows `chỉ còn 3`. |
| R15 | `admin-database.spec.ts`: a working save shows `Đã lưu.` in a live region and stays on the page. With the db-proxy dropping connections, a save shows `Không lưu được. Vui lòng thử lại.`, the typed values stay and the database is unchanged. A refused save focuses the first field at fault. |
| R16 | `admin-database.spec.ts`: with the db-proxy delaying 2 s, the button reads `Đang lưu…` and is disabled, and a second press sends no second request (Playwright request count). |
| R17 | `admin-database.spec.ts`: hide opens no dialog. Showing again brings back the same details and packs. |
| R18 | `db.test.ts`: `getCatalog` leaves out a hidden product. `carts.test.ts`: `readCart` drops its lines, and `setLine` won't add it. `orders.test.ts`: `createOrder` reports it as `gone`. `admin-database.spec.ts`: hiding `Dầu gội` with it in a cart removes it from home, search, deals and the `Nhu yếu phẩm` count, its page is not found, the cart drops it, and checkout opened before the hide names it as no longer for sale. |
| R19 | `admin-database.spec.ts`: `Thùng 24 chai` not for sale leaves the store's pack choice and stays on the edit page marked `Ngừng bán`. For sale again, it's back. |
| R20 | `categories.test.ts`: 3 store categories and 12 subcategories in order with product counts, hidden products included. `admin.spec.ts`: the same on the page. |
| R21 | `categories.test.ts`: add, rename, slug change, move to another parent (appended last), reorder within a parent, and a taken slug → slug error. `admin-database.spec.ts`: R21's acceptance criterion, then the old category address is not found. |
| R22 | `categories.test.ts` and `products.test.ts`: a product put in a store category, a subcategory put under a subcategory, and a store category given a parent are each refused. `admin.spec.ts`: the product form's choice lists only subcategories, the subcategory form's parent choice only store categories, and the store category form has no parent choice. |
| R23 | `categories.test.ts`: deleting a category with children or products (one hidden) deletes nothing. `admin-database.spec.ts`: `Nước suối` says to move its products first. An empty subcategory is gone after `Xóa`, and `Hủy` changes nothing. |
| R24 | `admin-database.spec.ts`: add `Đồ đông lạnh` with a subcategory and a product, and the store shows it with the neutral tint and generic icon, and its page works. |
| R25 | `orders.test.ts`: a placed order is `new`. `admin.spec.ts`: the order `global-setup.ts` inserts without a status (as orders were before this feature) shows `Mới`. |
| R26 | `orders.test.ts`: 60 orders → 50 newest then 10, filters for each status, open, and all, and search by `THY-…`, by its digits, and by phone typed with or without spaces. `store.test.ts`: `formatOrderTime` of 2026-12-14T02:05Z is `14/12/2026 09:05`. `admin-database.spec.ts`: 60 orders, the older page, the `Đã giao` filter surviving a reload, then a number search lists that order only. |
| R27 | `admin.spec.ts`: the seeded order (given an email and note) shows name, phone, email, address, note, `Thanh toán khi nhận hàng (COD)`, each line with pack, quantity, price and total, the totals, the time and `Mới`. |
| R28 | `store.test.ts`: `nextStatus` for every status. `orders.test.ts`: a move not allowed by `nextStatus` is refused. `admin-database.spec.ts`: three steps to `Đã giao`, then no controls. Cancelling a `Đang giao` order after `Hủy đơn` → `Đã hủy`, no controls. `Không` changes nothing. |
| R29 | `orders.test.ts`: cancelling restores stock in the same transaction, a line whose pack was deleted adds nothing, and `from` no longer current → nothing changes, `stale`. `admin-database.spec.ts`: 98 → 100 for 2 `Chai 500 ml`. Two tabs: cancel in one, `Đã xác nhận` in the other → `Đơn hàng vừa được cập nhật ở nơi khác.` with `Đã hủy`. |
| R30, R31 | `admin-database.spec.ts`: the seeded order shows `Mới` beside its number with `Giao hàng trong 2 giờ`. Moved to `Đang giao`, the shopper's reload shows `Đang giao` and no promise. `Đã hủy` shows no promise and the rest unchanged. |
| R32 | `admin-database.spec.ts` (db-proxy): 2 s delay → the orders skeleton, then the list. Proxy down → `LoadError` with `Thử lại` inside the admin frame. `admin.spec.ts`: `/admin/products/999999`, `/admin/orders/THY-000000` and `/admin/nonsense` show the admin not found page linking to `/admin`. |
| R33 | `admin.spec.ts`: an order search for `THY-999999`, and a product search for `xyz123`, show their messages. `admin-database.spec.ts`: no orders → `Chưa có đơn hàng nào.`, and a new store category → `Chưa có danh mục con.`. |
| R34 | Step 10's sweep at 412 and 1280 px: no sideways scroll on any admin page. At 412 px the orders list shows number, time, name, phone, total and status for each row. |
| R35 | `admin.spec.ts`: the R35 keyboard path (sign in, filter, open an order, open and `Esc` the cancel dialog with focus returned, edit a pack, `Xuống` a pack with focus kept, delete-dialog for an empty subcategory), with a focus ring at every stop. Axe at both sizes on every admin page. Live regions for `Đã lưu.`, the failure message and `Sai mật khẩu.`. |
| R36 | Step 10's sweep: no console error or warning on any admin page, signed in, with the service working. |
| R37 | `maintenance-database.spec.ts`: an open store shows `Đóng cửa hàng để cập nhật` and no banner. Pressing it opens no dialog and shows the banner and `Mở lại cửa hàng`. `admin-actions.test.ts`: `changeStoreOpen` signed out leaves `store_state` open. |
| R38 | `maintenance-database.spec.ts`: closed → `/`, a category, `/deals`, a search, a product, `/cart`, `/checkout` and the order link each show their content and `Cửa hàng đang cập nhật, tạm thời chưa nhận đơn.`. `/admin/orders` doesn't show it. |
| R39 | `maintenance-database.spec.ts`: closed, save a product, sign out, sign in, `/admin` still closed. `Mở lại cửa hàng`, then the shopper reloads `/`: no banner, and adding works. `db.test.ts`: the state is in the database (a new connection reads it). |
| R40 | `actions.test.ts`: `'closed'`, and no change to carts, orders or stock. `cart.test.tsx`: `closedAt` is the address before the change, and the old browser cart is kept. `maintenance-database.spec.ts`: a cart of 2 `Chai 500 ml`, `Thêm` on a tile → maintenance page (logo, texts, `Tải lại`, and no search, cart or category links), and `Tải lại` brings back the same address with 2 still in the cart. A filled checkout opened before the close → `Đặt hàng` saves nothing, stock is unchanged, and the maintenance page shows. |
| R41 | Step 10: closed, a pack price edit, a new subcategory and an order moved forward each work. `maintenance-database.spec.ts`: closing and reopening leaves products, stock, orders and carts unchanged (row comparison). |
| R42 | `maintenance-database.spec.ts`: two tabs, close in the first, `Đóng cửa hàng để cập nhật` in the second → still closed, and the second shows the banner and `Mở lại cửa hàng`. |
| R43 | `maintenance-database.spec.ts`: the store banner and the maintenance page at 412 and 1280 px, with no sideways scroll, axe clean and no console problems. `Tải lại` reached by `Tab` with its focus ring. |
| R44 | `maintenance-database.spec.ts`: closed, `request.get('/')` and a product page answer 200 with their content and the banner text, and without `Cửa hàng đang cập nhật` as a heading. |

## Risks

- **Moving every store route (step 1).** A route group and a catch-all could change a status, the `noindex` tag, or the known dev-versus-production not found difference. `server.spec.ts` already checks 404s, `noindex` and the not found page. Step 1 checks those first and has a fallback.
- **The proxy is not the guard.** A proxy bypass only skips a redirect: every route file and action calls `requireAdmin()`. Forgetting that call is the real risk. `admin-actions.test.ts` loops over every export of `admin-actions.ts`, so a new action without it fails a test.
- **Password guessing isn't limited, and a cookie lasts 7 days** (spec decision, 0012). Use a long password. Changing it signs every browser out.
- **`ADMIN_PASSWORD` missing in Vercel** means no one can sign in. That's safe, but step 12 sets it before the deploy.
- **The banners can lag on moves between pages.** Layouts don't render again when moving between pages, so a shopper who doesn't reload sees the banner only on the next full load. Their first write still gets the maintenance page. In the admin pages, R42 covers a stale control. Accepted: the spec says "on its next load".
- **A cart change at the instant of closing** can still save, since cart writes check with a separate read (0014). Orders lock, so stock can't change after the close returns.
- **Last save wins on stock while the store is open** (spec decision). A sale between opening and saving a pack is overwritten. The answer is to close the store first.
- **Lint limits (0002).** The pack form's checks and the orders query builder are the likeliest to pass complexity 15. Write one small check per field, and build the order filter from a lookup.
- **Shared test database.** Closing the store, or any admin save, in a parallel test would break other tests. Only `*database.spec.ts` files may do it, each test starts from `resetDatabase()` (which also reopens the store), and `e2e/db.ts`'s header says so.
- **Time format.** `vi-VN` puts the time first and ICU versions differ. `formatOrderTime` builds the string from parts with an explicit time zone. The console sweep catches a hydration mismatch.
- **Personal data.** Admin pages show shoppers' phones and addresses. They sit behind the password and `noindex`. Data stays demo data, as before.
