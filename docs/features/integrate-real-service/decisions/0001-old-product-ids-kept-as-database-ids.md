# 0001. The 24 products keep their old numbers as database ids

- **Status:** accepted
- **Date:** 2026-11-28

## Context

R9 moves a cart saved by the previous version into the server cart once. Those saved lines name products by the old catalog's ids (`p09`) and packs by an id within the product (`chai-500ml`). After this feature the site's code holds no product data (R3), so it can't keep a table from `p09` to `nuoc-suoi-tinh-khiet`.

## Decision

- The starting-catalog migration inserts the 24 products with ids 1 to 24, in the old order, so `p09` is product 9. It then moves the id sequence past 24.
- An old pack id is matched through the placeholder SKU, which R3 builds from the product's slug and the old pack id: `p09` + `chai-500ml` → product 9's slug + `-chai-500ml`.
- A line that doesn't match (unknown product, SKU since changed, pack not for sale) is dropped, as R9 says.

## Alternatives considered

- **A `legacy_id` column on products:** permanent schema for a one-time move.
- **An id-to-slug table in the code:** product data in the code, against R3.
- **Matching by position in the popularity order:** breaks as soon as Thy reorders products.

## Consequences

- Once Thy enters real SKUs, old saved carts can no longer be matched. By then, every browser that visited since launch has already been moved, and the rest drop their old lines, which R9 allows.
- Product ids 1 to 24 are fixed by the migration. New products get 25 and up.
