# Plan: three-product-store

Spec: [spec.md](spec.md)

## Approach

**The catalog** changes in a migration, `0006_three_products.sql`. It adds two store categories, two subcategories, two products and two packs, and sets `hidden` on every product but `soda-chanh`, matched by slug. Vercel's build applies each migration once, so the live store changes on release and later edits in the admin pages stay (R3). Hiding is an existing feature ([decision 0014](../../decisions/0014-order-status-hidden-products-closed-store.md)), so carts, orders and the admin pages need no change (R2, R4).

**Empty categories** are left out in `getCatalog()` in `src/lib/db.ts`, the one place every store page reads categories from. It keeps the subcategories some product for sale belongs to, then the categories with any left. Links, filters, search suggestions and the category page's not found follow from that (R5). The admin pages use `listCategories()`, so they still show all.

**Deals:** `navLinks` in `src/data/catalog.ts` adds the deals link only when `dealProducts` finds one, and `Home` shows its button on the same condition (R6).

**The look:** two entries in `CATEGORY_LOOKS`, two in `SUBCATEGORY_ICONS`, and two tint and icon color pairs in `src/index.css` (R8).

**Tests.** The existing tests check the store's behavior against the 24 starting products: deals, several packs, low stock, sold out. Three products can't cover that, so those tests keep the 24. A new `resetForTests()` in `db/db.mjs` resets the database, then runs `db/test-catalog.sql`, which shows the 23 again and removes the added rows. The new tests use plain `reset()`, the catalog the store really has.

## Files

| File | Change |
|---|---|
| `db/migrations/0006_three_products.sql` | New: the catalog change, because the live database changes only through migrations or the admin pages |
| `db/test-catalog.sql`, `db/db.mjs` | New SQL file and `resetForTests()`, used by both test runners, so the existing tests keep their 24 products |
| `src/test/db-setup.ts`, `e2e/db.ts` | Use `resetForTests()` |
| `src/lib/db.ts` | `getCatalog()` leaves out empty categories and subcategories |
| `src/data/catalog.ts`, `src/index.css` | Deals link only with a deal, and the new looks |
| `src/views/Home.tsx` | Deals button only with a deal |
| `src/components/SiteChrome.tsx`, `src/app/(store)/layout.tsx` | The search box's text and the description |
| `src/source.test.ts`, `e2e/server.spec.ts`, `e2e/quality.spec.ts` | The new description |
| `src/lib/db.test.ts`, `src/data/catalog.test.ts`, `e2e/database.spec.ts`, `e2e/admin-database.spec.ts` | New tests. Existing ones that expect an empty category in the store give it a product first |
| `docs/architecture.md`, `README.md`, `CHANGELOG.md`, `package.json` | Last step: three products, empty categories left out, the test catalog, and version 0.8.0 |

## Steps

- [ ] **1. Empty categories and deals.** `getCatalog()`, `navLinks` and `Home`, with their tests (R5, R6).
- [ ] **2. Looks and texts.** The two categories' colors and icons, the search box and the description (R7, R8).
- [ ] **3. The three products.** The migration, the test catalog and the tests for the released store (R1, R2, R3, R4).
- [ ] **4. Visual check** with the storefront-ui skill at 390 and 1366 px: home, the three category pages and the two new product pages (R8).
- [ ] **5. Docs and version,** then the full checks.

## Tests

| Req | Proved by |
|---|---|
| R1 | `database.spec.ts`, on a plain `reset()`: the home page, category pages, search, and an order for each product |
| R2 | `db.test.ts`: 23 hidden with their packs unchanged. `database.spec.ts`: one shown again comes back with its category |
| R3 | `db.test.ts`: show one again, run `migrate` again, still shown |
| R4 | `database.spec.ts`: a cart with a hidden product and `Soda chanh` keeps only the second |
| R5 | `db.test.ts`: empty ones left out, a sold-out product's kept. `database.spec.ts`: links, filters and `/c/do-an-vat` |
| R6 | `catalog.test.ts`: the link with and without a deal. `database.spec.ts`: the home page's button |
| R7 | `server.spec.ts`, `quality.spec.ts` and `browse.spec.ts` |
| R8 | `database.spec.ts`: sideways scroll and the accessibility scan on the released store. The visual check covers the look |

## Risks

- **The live catalog changes on release,** when `develop` is merged into `main`, not when this PR is merged into `develop`. The migration runs a minute or two before the new version is live, and in between the old version shows the old categories empty.
- **The placeholder prices can be ordered at once.** The right ones should be set in the admin pages just after release, or given before it.
- **A product or category added in the admin pages before release** with one of the new slugs (`dua-tuoi`, `hoa-tuoi`, `trai-cay`, `trai-cay-tuoi`, `lam-vuon-nong-trai`, `hoa-cay-canh`) makes the migration fail. The release then stops and the live store stays as it was. Any other product added before then is hidden too.
