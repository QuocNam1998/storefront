# product-details: plan

Spec: [spec.md](spec.md)

## Approach

Origin and storage become two text columns on `products`, empty by default ([decision 0011](../../../decisions/0011-product-origin-and-storage-columns.md)). They aren't keys in `attributes`, so integrate-real-service R27 and its browser test stay as they are. A new migration adds the columns and moves `Bảo quản lạnh.` out of `Nước ép cam`'s description into its storage text (R6). The migration must be new, because `0002` has already run in production.

`getCatalog()` in `src/lib/db.ts` reads both columns. `Product` in `src/data/catalog.ts` gets optional `origin` and `storage`, set only when the text isn't empty. That follows `Pack.itemLabel`, which `toPack` also sets only when present. So the page shows a row only for text it has (R3), and the hand-made test catalog in `src/test/catalog.ts` needs no change.

The product page gets one small `ProductInfo` component, beside `DeliveryCard` in `src/views/ProductPage.tsx`, its only caller. It renders a `<table>` with `<th scope="row">` labels (R5), so screen readers read each value with its label. Its rows are `Xuất xứ` (product), `Quy cách` (the chosen `pack.label`, which the page already tracks) and `Bảo quản` (product). Empty rows are dropped. The table holds nothing focusable.

The layout keeps one copy of the table in the page for both widths, with no duplicate hidden by CSS:

- **768 px and up:** the existing two-column grid under the product gets a second item. `ProductInfo` is a white bordered rounded card headed `Thông tin`, in the same classes as the `Mô tả sản phẩm` card. Grid items in one row share a top, which covers R2's line-up.
- **Below 768 px:** the grid itself becomes the white bordered card, and the description section drops its own card styles at that width, so it looks as it does today. `ProductInfo` is a cream (`bg-mist`) rounded box inside it, under the description. Its `Thông tin` heading is hidden from sight but kept for screen readers (`sr-only`), so the table still has a name.

It reuses theme tokens (`surface`, `mist`, `line`, `ink-soft`) and the description card's classes. Nothing new goes into `src/lib/`, and no dependency is added. The loading skeleton, error page and not found page don't change.

## Files

| File | Change |
|---|---|
| `db/migrations/0003_product_origin_storage.sql` | New, because the schema and a starting-catalog row change in production, where `0002` has already run. Adds `origin TEXT NOT NULL DEFAULT ''` and `storage TEXT NOT NULL DEFAULT ''` to `products`. For `nuoc-ep-cam` it sets the description to `Nước cam ép nguyên chất, không thêm đường.` and the storage to `Bảo quản lạnh`, but only while the description still reads exactly as in `0002`, so text edited by hand is never overwritten. |
| `src/data/catalog.ts` | `Product` gets `origin?: string` and `storage?: string`, each set only when the database holds text. |
| `src/lib/db.ts` | `ProductRow` and the products query gain `origin` and `storage`. The row → product mapping in `toProducts` moves into a `toProduct(row, packs)` beside `toPack`, which sets the two fields only when they aren't empty, so `toProducts` stays inside the lint complexity limit. The `getCatalog` JSDoc still holds: brand, SKU, barcode and attributes are never read. |
| `src/views/ProductPage.tsx` | New `ProductInfo({ product, pack })` beside `DeliveryCard`. The bottom grid gets the phone card classes and `ProductInfo` as its second item. The description section's card classes become `md:` only. |
| `src/lib/db.test.ts` | Starting data: origin and storage empty everywhere except `Nước ép cam`'s storage, whose description has lost the sentence. `getCatalog`: the fields come through when set and are absent when empty. |
| `e2e/browse.spec.ts` | Desktop order gains `Thông tin` (ui-redesign R13, changed). Layout at both widths, empty rows, `Nước ép cam`'s row and description, and the table's accessible structure, all on the starting data. |
| `e2e/database.spec.ts` | Origin and storage set in the database: rows show on reload, `Quy cách` follows the pack, an origin-only product, and the axe and width checks with three rows. |
| `docs/decisions/0011-product-origin-and-storage-columns.md` | Written with this plan (status `proposed`). David accepts it when he approves the plan. |
| `docs/architecture.md` | Last step. **Catalog** row: products carry an optional origin and storage text. **Database** row: `getCatalog()` reads origin and storage too, still never brand, SKU, barcode or attributes, and `db/migrations/` cites decision 0011 beside 0009. |

## Steps

- [x] **1. Columns and starting data.** Migration `0003`, plus the `db.test.ts` starting-data checks. `pnpm db:migrate` locally. *(R4, R6)*
- [x] **2. Catalog reads them.** `Product` fields, the query, `toProduct`, and the `getCatalog` tests. *(R3, R4)*
- [x] **3. The table on the product page.** `ProductInfo` and both layouts. `browse.spec.ts` tests on the starting data. Visual check at 1280 px and 412 px against both mockups, following the `storefront-ui` skill. *(R1, R2, R3, R5, R6; ui-redesign R13, changed)*
- [x] **4. Database-driven checks.** `database.spec.ts` tests that set origin and storage and put them back afterwards. Confirm the R27 test still passes unchanged. *(R1, R3, R4, R5; integrate-real-service R27, changed)*
- [x] **5. Architecture.** Update the Catalog and Database rows of `docs/architecture.md` as listed in Files. Run `pnpm check`.

## Tests

| Req | Test |
|---|---|
| R1 | `database.spec.ts`: `Nước suối tinh khiết` with origin `Đà Lạt` and a storage text. With `Lốc 6 chai` chosen, the rows read `Xuất xứ` `Đà Lạt`, `Quy cách` `Lốc 6 chai` and `Bảo quản` with its text. Choosing `Thùng 24 chai` changes only `Quy cách`. |
| R2 | `browse.spec.ts` on `Nước ép cam`. Desktop: the `Thông tin` card sits right of `Mô tả sản phẩm` with equal tops. Phone (Pixel 7, 412 px): the table is below the description text and inside the same white card, its box's background is the cream color, and the `Thông tin` heading isn't visible. No sideways scroll at either width (the width check in R5). |
| R3 | `browse.spec.ts`: `Nước suối tinh khiết` on the starting data shows only the `Quy cách` row. `database.spec.ts`: origin set and storage empty → `Xuất xứ` and `Quy cách`, no `Bảo quản` row. `db.test.ts`: `getCatalog` leaves `origin` and `storage` off a product whose text is empty. |
| R4 | `db.test.ts`: on a freshly filled database every origin is empty, and every storage is empty except `Nước ép cam`'s. `getCatalog` returns origin `Đà Lạt` once it's set. `database.spec.ts`: setting the origin in the database shows it on the next load (R1's test). |
| R5 | `browse.spec.ts`: each row has a row header (`Xuất xứ`, `Quy cách`, `Bảo quản`) read with its value, and the table holds no link, button or other focusable element. `database.spec.ts`: with all three rows, `expectAccessibleAtBothWidths` passes. |
| R6 | `db.test.ts`: `Nước ép cam`'s description is `Nước cam ép nguyên chất, không thêm đường.` and its storage is `Bảo quản lạnh`. `browse.spec.ts`: its page's description doesn't contain `Bảo quản lạnh`, and the `Bảo quản` row reads `Bảo quản lạnh`. |
| ui-redesign R13 (changed) | `browse.spec.ts` desktop order test: `Thông tin` heading after `Mô tả sản phẩm`, before `Có thể bạn cũng thích`. |
| integrate-real-service R27 (changed) | Its existing `database.spec.ts` test passes unchanged: attributes with `origin` still show nothing. |

## Risks

- **The phone layout moves the card styles.** The white card on phones moves from the description section to the grid around it. The description must look as it does today, and the desktop cards mustn't pick up a border on the wrapper. Step 3's visual check at both widths covers this.
- **Production data for R6.** The migration changes `Nước ép cam` only while its description is still the original one. If it was edited by hand in production, R6 doesn't apply there and the description keeps the edit. The deploy log shows whether `0003` applied, and a check of the product page after deploying shows R6.
- **Deploy order.** Vercel runs the migration before the build, and the new columns have defaults, so the store still running the old code keeps working while the new build is deployed.
- **Stale servers in browser tests.** Before `pnpm check`, look for a dev server on 5173, the test proxies on 5434/5435 and any leftover `next-server`. A reused server means an old build or the dev database.
