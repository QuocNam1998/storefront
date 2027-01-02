# Changelog

All notable changes to this project are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [0.8.1] - 2027-01-02

### Security

- Five wrong admin passwords from one internet address within 10 minutes block sign-in from it until the 10 minutes end, and the sign-in page says to wait. The store, and browsers already signed in, aren't affected.
- The database keeps the IP and the time of the latest try of everyone who tried to sign in to the admin pages.

## [0.8.0] - 2027-01-01

### Added

- Two products: `Dừa tươi` in the new category `Trái cây`, and `Hoa tươi` in the new category `Làm vườn & Nông trại`. Their prices and stock are placeholders until the real ones are entered in the admin pages.

### Changed

- A category or subcategory shows in the store only while it has a product for sale. The admin pages still list them all.
- The links to `Ưu đãi` show only while something is on a deal, and a product page's `Có thể bạn cũng thích` only when there's something to list.
- The search box reads `Tìm sản phẩm…`, and the store's description no longer names categories.

### Removed

- 23 of the 24 products the store opened with, and the categories this leaves empty, deleted for good. `Soda chanh` stays. Past orders keep their lines.

## [0.7.0] - 2027-01-01

### Added

- The `Quản lý cửa hàng` title on the admin pages opens the store.
- A notice before leaving a product or pack with unsaved changes, whether by the title, any other link on the page or `Đăng xuất`. Reloading or closing the tab brings up the browser's own question.

## [0.6.0] - 2027-01-01

### Added

- Shoppers can type a quantity into every quantity stepper: on the product page, cart lines and product tiles. It takes effect on Enter or on leaving the field, and a number above what's in stock drops to what's left, with `Đã đạt số lượng còn trong kho`.
- The product page always shows how many of the chosen pack are left, for example `Còn 100 trong kho`.

### Changed

- A cart line is no longer limited to 99. What's in stock is the only limit.
- On phones, the product page's stock message shows in the bar at the bottom of the screen, beside the quantity.

### Fixed

- The cart count no longer spills out of its yellow circle when the cart holds more than 99 items.

## [0.5.2] - 2026-12-31

### Changed

- Once a feature passes `/verify`, Claude opens its pull request, watches CI and reports the result.
- Every pull request into `develop` carries its own changelog entry and version bump, and `/verify` checks for both.

## [0.5.1] - 2026-12-31

### Added

- A pull request's preview database on Neon is deleted when the pull request closes, so previews no longer use up the free plan's 10 database branches and fail to deploy.

### Fixed

- A browser test that failed at random, because it sometimes took the page's own cart load for the add it was waiting for.

## [0.5.0] - 2026-12-28

### Added

- Product photos in the admin product form: adding, replacing and removing one. JPEG, PNG and WebP up to 10 MB are accepted, and an iPhone's HEIC photos work too. The form shows the photo cropped to a square, as shoppers will see it, and nothing changes in the store until `Lưu`. If the photo can't be stored, nothing else is saved either.
- Shoppers get each photo upright, at most 1000 px wide and 300 KB, with no location in it. Photos are kept in Vercel Blob.
- A button on the admin sign-in page that shows or hides the password.

## [0.4.0] - 2026-12-23

### Added

- Admin pages at `/admin`, behind one password set in `ADMIN_PASSWORD` on the host. A sign-in lasts 7 days, `Đăng xuất` ends it, and with no password set no one can sign in. The server checks the sign-in on every admin page and every change, not only through the pages. Search engines are told not to index them, and no store page links to them.
- Orders: the open orders on `/admin`, and every order on `/admin/orders`, filtered by status and searched by order number or phone, 50 to a page. An order's page shows its lines, totals, shopper and address, and moves it one step forward (`Mới` → `Đã xác nhận` → `Đang giao` → `Đã giao`) or cancels it while it's still open, which puts its packs back in stock.
- Products: the list (hidden ones included), adding and editing a product, hiding or showing it, and its place in the store.
- Packs: adding and editing a product's packs (name, size and unit, price, deal price, stock, SKU, barcode, for sale or not), and their order on the product page.
- Categories: the store categories and their subcategories with product counts, adding and editing them, their order, and deleting one with no subcategories and no products, after asking.
- Closing the store while it's updated. Every store page then says `Cửa hàng đang cập nhật, tạm thời chưa nhận đơn.` and still shows the catalog. A cart change or an order is refused, and shows a maintenance page whose `Tải lại` comes back to the same address. The admin pages keep working, and reopening ends it.
- The order confirmation shows the order's status.
- The product page shows where a product comes from (`Xuất xứ`), the chosen pack (`Quy cách`) and how to store it (`Bảo quản`). A row with no text is left out.

### Changed

- The 2-hour delivery promise on the order confirmation shows only while the order is `Mới` or `Đã xác nhận`.
- A hidden product, or a pack no longer for sale, leaves the store and carts on the next load, but stays in past orders.
- Every order placed before this version is `Mới`.

### Fixed

- Hovering − or + on a quantity stepper no longer covers its border and rounded corners.

## [0.3.0] - 2026-11-30

### Changed

- The catalog, stock, carts and orders live in a Postgres database (Neon, through Vercel) instead of the site's code and the shopper's browser. A change to a price, stock count, name or product in the database shows on the next page load, with no deploy.
- Stock is counted for each pack and drops as orders are placed. A tile shows the stock of the pack it adds, and the product page shows the chosen pack's.
- A cart line stops at what the pack has left, and says `Đã đạt số lượng còn trong kho`.
- The cart is kept on the server and tied to the browser by a cookie. A cart saved in the browser by the previous version moves to the server once.
- Placing an order checks stock, availability and prices on the server. If a line is short, no longer sold or at a new price, nothing is ordered, and checkout says which lines and shows the cart as it now is.
- The order confirmation link uses a random code instead of the order number, and opens on any device. The order number is still `THY-` plus 6 digits.
- Orders saved in the browser by the previous version are dropped, and their links say the order wasn't found.
- Checkout's and the footer's demo notes no longer say anything is saved in this browser.
- Every page is rendered per request. An unknown product's not found page is now drawn in the browser, like an unknown category's, and still answers 404.

### Added

- A skeleton in each page's shape when the database is slow, and skeletons for the cart parts instead of an empty cart.
- An error page with `Thử lại` when the database can't be reached, and a 10-second limit on every read.
- `Đang đặt hàng…` while an order is placed, a message when placing fails, and a message when a cart change can't be saved.
- Product photos from the database, on trusted hosts only, with the placeholder when one is missing or fails to load.
- `docker compose up -d`, `pnpm db:migrate` and `pnpm db:reset` for the local database. Tests run against their own database, and CI against its own Postgres.

## [0.2.1] - 2026-11-23

### Changed

- The store runs on Next.js 16 instead of Vite and React Router, and deploys to Vercel. Every address and page looks and works as before.
- Catalog pages arrive from the server with their content already in the page: home, categories (already filtered and sorted as the address says), deals, search, product pages and the not found page.
- The not found page answers with a 404 status, for an unknown address, category or product.
- The saved cart and orders are read once the page has loaded, so the cart count and contents appear a moment after the page. They keep the same saved names, so a cart or order saved before this release is still there.
- On a phone, the not found page for an unknown product now shows the site header, like every other not found page.
- Browser tests run against the built store instead of the development server.

### Added

- `pnpm start` serves the built store.
- Browser tests for server rendering, status codes, page details, console errors, and moving between pages without a reload.

### Removed

- `pnpm preview`, replaced by `pnpm start`.

## [0.2.0] - 2026-11-22

### Changed

- New look from Thy's mockups: a warm cream page, white rounded cards, deep forest green for actions and prices, and one yellow accent for deals, cart counts and the home banner.
- The header has a basket logo mark, a wider search field and a black `Giỏ hàng` cart button with the count in a yellow circle. The row of category links under it is gone.
- The home page opens with a green delivery banner, then shows all 24 products in one grid.
- Product tiles have a full-width `Thêm vào giỏ` button that turns into a green `N trong giỏ` quantity bar, and the buttons in a row line up.
- The product page has a breadcrumb, a category chip, large pack cards, an add button showing the total, and `Có thể bạn cũng thích` for similar products. On a phone it has no site header: back and cart buttons sit on the photo, and the add bar is fixed to the bottom of the screen.
- Cart lines show the product's image, with the line total in green.

### Added

- From 1280 px, the home, category, deals and search pages have a category sidebar with product counts and a cart panel that stays in view. Below that, a row of category icon tiles.
- On phones, a black cart bar fixed to the bottom of the shop pages once the cart has items.
- `Mua ngay` on the product page adds the chosen pack and goes straight to checkout.
- A delivery and payment card on every product page.

## [0.1.0] - 2026-11-22

### Changed

- The storefront is now **Cửa hàng của Thy**, a Vietnamese neighborhood grocery selling snacks, water and drinks, and everyday essentials, in place of the Second Crack coffee store. The whole interface is in Vietnamese and every price is in whole đồng.
- New calm look: a pale blue-green page, one sea-green action color, apricot only for deals, the Be Vietnam Pro typeface, no drop shadows and no load animations.
- Cart lines are one product in one pack, up to 99 each, and the cart is saved under a new key, so a coffee cart is never read.
- Checkout asks for a phone number and a two-level Vietnamese address (no district or postal code), with an optional note for the driver. Delivery is 20.000 ₫, free from 300.000 ₫, within 2 hours. Cash on delivery is the only payment method.
- Orders get `THY-` ids.

### Added

- 24 products in 3 categories and 12 subcategories, each with one or more packs and a stock level.
- Unit prices (per 100 g, per litre or per item) on tiles and product pages, and deals with a discount badge and the old price struck through.
- Header search that ignores accents and case, with a results page.
- Category pages with a subcategory filter, four sorts and an in-stock-only option, all kept in the address.
- Deals page, and a home page with the delivery promise, category tiles, a deals row and a row per category.
- Add to cart straight from a product tile, which turns into a quantity control.
- Free-delivery progress bar in the cart drawer and on the cart page.
- Product images fall back to a placeholder in the category's color with the subcategory's icon until a photo is added.
- Browser checks for every page: Vietnamese text and store name, no coffee words or dollars, an axe accessibility scan, no sideways scrolling at 390 and 1366 px, a keyboard-only order with a visible focus ring, and no motion under reduced motion.

### Removed

- The coffee catalog, brewing gear, roast dates, grind choice, the roast scale and the US shipping methods.

## [0.0.2] - 2026-11-22

### Added

- Lint limits: `pnpm lint` and CI fail on a function with a complexity above 15, nesting deeper than 3 or more than 4 parameters, and on a needless `else`, lone `if` or trailing `return`.
- Lint on edit: in Claude Code, each `.ts`/`.tsx` file Claude writes or edits is linted straight away, and any errors are shown to Claude in the same turn.
- `pnpm check` runs the tests, browser tests, lint and type-checking build in one go.
- `storefront-ui` skill for building UI inside the site's existing look: theme tokens, reuse before writing, and a visual check at desktop and phone sizes.
- KISS and DRY coding rules in `CLAUDE.md`, with decision 0002 recording the approach.

### Changed

- `/spec` asks about states, phone layout and keyboard use for UI features. `/plan` names the code it reuses and gives a reason for each new file. `/implement` and `/verify` run `pnpm check`, and `/verify` adds a KISS / DRY review.
- Claude Code's browser tool output, including visual-check screenshots, is kept out of git.

## [0.0.1] - 2026-11-22

### Added

- `pnpm test` runs unit and component tests with Vitest, jsdom and Testing Library. Starter tests cover shipping costs, the next roast date and the cart.
- `pnpm test:e2e` runs browser tests with Playwright in Chromium at desktop and phone sizes, starting the dev server when one isn't already running. A starter test places a full order from a product page.
- GitHub Actions CI runs lint, build and both test suites on every push and pull request, and keeps the browser test report when a run fails.
- Spec-driven workflow docs: architecture overview, decision records and feature specs and plans under `docs/`.

### Changed

- README and `docs/architecture.md` describe the test commands and the one-time Chromium install.
