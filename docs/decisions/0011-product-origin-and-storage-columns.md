# 0011. Product origin and storage as their own columns

- **Status:** accepted
- **Date:** 2026-12-06
- **Raised by:** product-details

## Context

product-details shows each product's origin (`Xuất xứ`) and storage text (`Bảo quản`) on its product page. Thy will enter both through the admin pages. [Decision 0009](0009-store-tables.md) gave products an `attributes` JSONB set, and integrate-real-service even named origin as an example attribute, but its R27 says attributes are never shown to shoppers, and `getCatalog()` never reads them. The admin feature's plan needs to know where these two fields live.

## Decision

Migration `0003_product_origin_storage.sql` adds two columns to `products`:

- `origin TEXT NOT NULL DEFAULT ''`: where the product comes from (`Bến Tre`).
- `storage TEXT NOT NULL DEFAULT ''`: how to store it (`Ngăn mát tủ lạnh`).

An empty string means "not entered yet", like `description`. `getCatalog()` reads both, and the store shows them only on the product page. `attributes` stays unread and hidden, as R27 says.

## Alternatives considered

- **Keys in `attributes` (`{"origin": …, "storage": …}`):** no schema change, but the store would then read some attribute keys and hide the rest. That breaks R27's simple rule ("attributes change nothing a shopper sees") and its existing browser test, which sets `{"origin": "Đà Lạt"}` and expects no change. Nothing in the database would check the keys' names or that the values are text, and the admin form would need to know which keys are special.
- **A separate `product_details` table:** one row per product with two text fields adds a join and nothing else.
- **Origin or storage per pack:** the spec makes them product-level (a non-goal).

## Consequences

- The admin feature edits origin and storage as two plain text fields beside the description.
- Adding another shown detail later (say, ingredients) means another column and migration, which is the point: what shoppers see is listed in the schema.
- `attributes` keeps meaning "stored, never shown".
