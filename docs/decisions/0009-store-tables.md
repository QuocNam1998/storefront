# 0009. Store tables: categories, products, packs, carts and orders

- **Status:** accepted
- **Date:** 2026-11-28
- **Raised by:** integrate-real-service

## Context

David chose the catalog's shape: categories (with a parent) → products → product variants, where each variant is a pack with its own SKU, price and stock. His starting tables were:

```sql
CREATE TABLE categories (id SERIAL PRIMARY KEY, parent_id INT REFERENCES categories(id), name TEXT NOT NULL);
CREATE TABLE products (id SERIAL PRIMARY KEY, category_id INT NOT NULL REFERENCES categories(id), name TEXT NOT NULL,
  brand TEXT, attributes JSONB NOT NULL DEFAULT '{}');
CREATE TABLE product_variants (id SERIAL PRIMARY KEY, product_id INT NOT NULL REFERENCES products(id),
  sku TEXT UNIQUE NOT NULL, barcode TEXT, sold_by TEXT NOT NULL, pack_size NUMERIC, pack_unit TEXT,
  price INT NOT NULL, currency CHAR(3) NOT NULL DEFAULT 'VND', attributes JSONB NOT NULL DEFAULT '{}',
  is_active BOOLEAN NOT NULL DEFAULT true);
```

The integrate-real-service spec (R3, R5, R20, R23) needs things these don't hold yet: slugs, descriptions, image addresses, pack labels, deal prices, stock counts and display order. Carts (R8) and orders (R10–R12, R28) need tables too. Admin pages and shopper accounts will read and write all of these.

## Decision

Migration `0001_store_tables.sql` creates the tables below. Additions to David's tables are marked ➕.

**categories:** `id`, `parent_id` (null for a store category; a subcategory's parent is a store category), `name`, ➕ `slug TEXT NOT NULL UNIQUE`, ➕ `position INT NOT NULL` (order among siblings).

**products:** `id`, `category_id INT NOT NULL` (always a subcategory), `name`, `brand`, `attributes`, ➕ `slug TEXT NOT NULL UNIQUE`, ➕ `description TEXT NOT NULL DEFAULT ''`, ➕ `image_url TEXT` (a full web address or null; files themselves live in object storage, never here), ➕ `position INT NOT NULL` (popularity order, the default sort).

**product_variants** (packs): `id`, `product_id ... ON DELETE CASCADE`, `sku`, `barcode`, `attributes`, `is_active`, and:
- `sold_by TEXT NOT NULL DEFAULT 'each' CHECK (sold_by IN ('each', 'weight'))`: David's values. `each` is "by the pack". The store sells only `each` for now (R26).
- `pack_size NUMERIC NOT NULL CHECK (pack_size > 0)`, `pack_unit TEXT NOT NULL CHECK (pack_unit IN ('g', 'ml', 'item'))`: the pack's total amount (`Lốc 6 chai` is 3000 ml), which unit prices are worked out from. Now required, since every pack has one.
- ➕ `item_label TEXT`: what one item is called when the unit is `item` (`cuộn`), for the unit price `7.900 ₫/cuộn`.
- ➕ `label TEXT NOT NULL`: `Chai 500 ml`.
- `price INT NOT NULL CHECK (price > 0)`: the regular price in whole đồng ([decision 0003](0003-prices-in-whole-vnd.md)).
- ➕ `deal_price INT CHECK (deal_price > 0 AND deal_price < price)`: set only while the pack is on a deal. The store shows the deal price as the price and the regular price struck through.
- ➕ `stock INT NOT NULL DEFAULT 0 CHECK (stock >= 0)`: in packs. The check is the last guard behind R7's "never below 0".
- ➕ `position INT NOT NULL`: order among the product's packs. The first pack for sale is the one tiles show and add.

**cart_items:** `shopper_id UUID NOT NULL`, `variant_id INT NOT NULL REFERENCES product_variants(id) ON DELETE CASCADE`, `qty INT NOT NULL CHECK (qty BETWEEN 1 AND 99)`, `added_at TIMESTAMPTZ NOT NULL DEFAULT now()` (line order), primary key `(shopper_id, variant_id)`. A shopper has no row of their own until accounts exist. The id is the random value in their cookie.

**orders:** `id SERIAL`, `number TEXT NOT NULL UNIQUE DEFAULT 'THY-' || nextval('order_number_seq')` (a sequence from 100000 to 999999, so every number is `THY-` plus 6 digits and none repeats), `code TEXT NOT NULL UNIQUE` (the link's random code: 16 random bytes in base64url, 22 characters), `shopper_id UUID NOT NULL`, `created_at TIMESTAMPTZ NOT NULL DEFAULT now()`, the shopper's `name`, `phone`, `email`, `street`, `ward`, `province`, `note`, `payment TEXT NOT NULL DEFAULT 'cod'`, and `subtotal`, `delivery`, `total` in whole đồng.

**order_items:** `order_id ... ON DELETE CASCADE`, `position`, `variant_id ... ON DELETE SET NULL`, and a copy of what the shopper saw: `product_name`, `product_slug`, `pack_label`, `unit_price`, `qty`, `line_total` (R28). Primary key `(order_id, position)`.

What counts as "for sale" (`is_active` and `sold_by = 'each'`), and hiding products with no pack for sale, is decided in the one query that reads the catalog, not in the tables. Admin pages will see every row.

## Alternatives considered

- **David's `currency CHAR(3)` column:** left out. [Decision 0003](0003-prices-in-whole-vnd.md) keeps one currency, and the spec lists other currencies as a non-goal. A column every row fills with `VND` adds nothing until a currency feature, which would add it with its own migration. _David to confirm when accepting this decision._
- **Stock on the product:** the spec puts stock on each pack (R5).
- **A separate `subcategories` table:** two levels are a non-goal limit, not a rule the store needs to enforce, and David's `parent_id` keeps the door open.
- **Random order numbers with a retry on collision (as today):** a sequence can't collide, needs no retry loop, and the link's random code already keeps orders unguessable. The cost is that order numbers reveal roughly how many orders there have been.
- **A `carts` table:** nothing about a cart besides its lines needs storing yet. Accounts can add one.
- **Prices or stock as `NUMERIC`:** whole đồng and whole packs fit `INT`. Selling by weight will revisit stock with its own feature.

## Consequences

- Admin can edit every field the store shows, plus brand, barcode, attributes and real SKUs, without a schema change.
- Selling by weight needs only code and maybe a stock unit: `sold_by` and the pack's size are already stored.
- Deleting a product removes its packs and any cart lines for them, while past orders keep their copied lines.
- Subcategory depth isn't enforced by the database. A product pointed at a store category, or a third level, would be the admin feature's job to prevent.
