# Plan: three-product-store

Spec: [spec.md](spec.md)

## Approach

**The catalog** changes in a migration, `0006_three_products.sql`. It deletes 23 of the 24 opening products by id, because names and slugs can be edited in the admin pages and ids can't. Then it deletes the opening categories left empty, and adds two store categories, two subcategories, two products and two packs. Vercel's build applies each migration once, so the live store changes on release and later edits in the admin pages stay (R3). The tables already do the rest ([decision 0009](../../../decisions/0009-store-tables.md)): deleting a product deletes its packs and cart lines, while past orders keep their copied lines (R4, R9).

**Empty categories** are left out in `getCatalog()` in `src/lib/db.ts`, the one place every store page reads categories from. It keeps the subcategories some product for sale belongs to, then the categories with any left. Links, filters, search suggestions and the category page's not found follow from that (R5). The admin pages use `listCategories()`, so they still show all.

**Deals:** `navLinks` in `src/data/catalog.ts` adds the deals link only when `dealProducts` finds one, and `Home` shows its button on the same condition (R6).

**The look:** two entries in `CATEGORY_LOOKS`, two in `SUBCATEGORY_ICONS`, and two tint and icon color pairs in `src/index.css` (R8).

**Tests.** The existing tests check the store's behavior against the 24 opening products: deals, several packs, low stock, sold out. Three products can't cover that, so those tests keep the 24: `resetTestDatabase()` in `db/db.mjs` applies every migration but 0006. The new tests then run `migrate()`, which applies 0006 to a store with carts and orders in it, as the release does.

## Files

| File | Change |
|---|---|
| `db/migrations/0006_three_products.sql` | New: the catalog change, because the live database changes only through migrations or the admin pages |
| `db/db.mjs` | `resetTestDatabase()`, used by both test runners, so the existing tests keep their 24 products |
| `src/test/db-setup.ts`, `e2e/db.ts` | Use `resetTestDatabase()` |
| `src/lib/db.ts` | `getCatalog()` leaves out empty categories and subcategories |
| `src/data/catalog.ts`, `src/index.css` | Deals link only with a deal, and the new looks |
| `src/views/Home.tsx` | Deals button only with a deal |
| `src/views/ProductPage.tsx` | Found in the visual check: no `Có thể bạn cũng thích` heading over an empty list (R10) |
| `src/app/admin/(signed-in)/products/` | Found while building: its three pages offered the store's categories, which now leave out empty ones, so they read `listCategories()` instead and a new category can still be chosen for its first product (R5) |
| `src/components/SiteChrome.tsx`, `src/app/(store)/layout.tsx` | The search box's text and the description |
| `src/source.test.ts`, `e2e/server.spec.ts`, `e2e/quality.spec.ts` | The new description |
| `src/lib/db.test.ts`, `src/data/catalog.test.ts`, `e2e/database.spec.ts`, `e2e/admin-database.spec.ts` | New tests. Existing ones that expect an empty category in the store give it a product first |
| `docs/architecture.md`, `README.md`, `CHANGELOG.md`, `package.json` | Last step: three products, empty categories left out, the tests' starting catalog, and version 0.8.0. New README screenshots |

## Steps

- [x] **1. Empty categories and deals.** `getCatalog()`, `navLinks` and `Home`, with their tests (R5, R6).
- [x] **2. Looks and texts.** The two categories' colors and icons, the search box and the description (R7, R8).
- [x] **3. The three products.** The migration, the tests' database and the tests for the released store (R1, R3, R4, R9).
- [x] **4. Visual check** with the storefront-ui skill at 390 and 1366 px: home, the three category pages and the two new product pages (R8).
- [x] **5. Docs and version,** then the full checks.

## Tests

| Req | Proved by |
|---|---|
| R1 | `database.spec.ts`, after the release: the home page, category pages, search, and an order for each product |
| R3 | `db.test.ts`: change a price, run `migrate` again, still changed |
| R4 | `database.spec.ts`: a cart with a deleted product and `Soda chanh` keeps only the second |
| R5 | `db.test.ts`: empty ones left out, a sold-out product's kept. `database.spec.ts`: links, filters and `/c/do-an-vat` |
| R6 | `catalog.test.ts`: the link with and without a deal. `database.spec.ts`: the home page's button |
| R7 | `server.spec.ts`, `quality.spec.ts` and `browse.spec.ts` |
| R8 | `database.spec.ts`: sideways scroll and the accessibility scan on the released store. The visual check covers the look |
| R9 | `db.test.ts`: what's left in each table, a renamed product deleted, one added in the admin pages kept with its category, an old order's lines kept and the order cancelled. `database.spec.ts`: the admin lists and the not found page |
| R10 | `database.spec.ts`: no heading after the release, and there with a second product |

## Risks

- **The deletion is permanent.** Once released, the 23 products can only come back by entering them again, or from Neon's own restore while it still reaches back that far. Any photo already uploaded for one stays in Blob storage, unused.

- **The live catalog changes on release,** when `develop` is merged into `main`, not when this PR is merged into `develop`. The migration runs a minute or two before the new version is live, and in between the old version shows the new categories in a neutral color and a deals page with nothing on it.
- **The placeholder prices can be ordered at once.** The right ones should be set in the admin pages just after release, or given before it.
- **A product or category added in the admin pages before release** with one of the new slugs (`dua-tuoi`, `hoa-tuoi`, `trai-cay`, `trai-cay-tuoi`, `lam-vuon-nong-trai`, `hoa-cay-canh`) makes the migration fail. The release then stops and the live store stays as it was. Any other product added before then stays, so the store would show more than three.
