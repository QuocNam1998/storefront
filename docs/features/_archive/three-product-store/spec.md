# three-product-store

> Cut the store down to three products: coconut, a soft drink and flowers, each in a category that fits it.

## Problem

The store opened with 24 products in three categories, and most of them aren't wanted. Shoppers should see only coconut, a soft drink and flowers. The water category can hold the soft drink, coconut needs a new fruit category, and flowers need a new gardening and farming category.

On 2027-01-01 the live store showed all 24 products. None of them is a fresh coconut or flowers.

## Goals

- Shoppers see exactly three products, in three categories.
- The products the store no longer wants are gone for good, from the admin pages too.
- The store never shows a category, filter or deals link that leads to an empty list.

## Non-goals

- Deleting a product or category added in the admin pages after the store opened.
- Photos. The new products show the category-colored placeholder until photos are added in the admin pages.
- Changing past orders, or the admin pages.

## Requirements

It changes these:

- **integrate-real-service R3** (the store starts with 24 products for sale): a new database now ends with three (R1, R9).
- **integrate-real-service R4 and implement-admin-feature R24** (a new category or subcategory shows on the next page load): it now shows once it has a product for sale (R5).
- **nextjs-migration R3** (every page keeps the store description) and **ui-redesign R4** (the search box's placeholder): both texts change (R7).

- **R1.** The store sells exactly these products, in this order:

  | Product | Category › subcategory | Packs and regular price | Stock |
  |---|---|---|---|
  | `Soda chanh` (already in the store) | `Nước uống` › `Nước có ga` | `Lon 330 ml` and `Lốc 6 lon`, prices unchanged | unchanged |
  | `Dừa tươi` (new) | `Trái cây` (new) › `Trái cây tươi` (new) | `1 quả`, 20.000 ₫ (placeholder) | 100 (placeholder) |
  | `Hoa tươi` (new) | `Làm vườn & Nông trại` (new) › `Hoa & cây cảnh` (new) | `1 bó`, 50.000 ₫ (placeholder) | 100 (placeholder) |

- ~~R2~~ removed: the other products were to be hidden, but on 2027-01-01 deleting them was chosen instead (R9).
- **R3.** This happens to the live store when this version is released, with nothing to do by hand. It happens once: later releases don't undo changes made in the admin pages.
- **R4.** A cart holding a deleted product loses that line and keeps the others.
- **R5.** The store leaves out a category with no product for sale, and a subcategory with none, from every list, link and filter. Such a category's address shows the not found page. An out-of-stock product still counts as for sale. The admin pages still list every category.
- **R6.** While nothing is on a deal, the store shows no `Ưu đãi` link and the home page no `Xem ưu đãi` button. Both come back with the first deal.
- **R7.** The search box reads `Tìm sản phẩm…`, and the store's description reads `Tạp hóa gần nhà. Giao hàng trong 2 giờ.`, so neither names categories that may change.
- **R8.** `Trái cây` and `Làm vườn & Nông trại` each have their own tint and icon, like the older categories. The pages don't scroll sideways at 390 px or 1366 px, and the accessibility checks pass.
- **R9.** The other 23 products the store opened with are deleted from the database with their packs, whatever they've been renamed to since. So are the opening categories and subcategories this leaves empty. This can't be undone. Past orders still read as they did, and can still be moved along or cancelled. Anything else added in the admin pages stays, as does a category it's in.
- **R10.** A product page shows `Có thể bạn cũng thích` only when there's another product in the category to list there. This changes grocery-store R15, which always shows it.

## Acceptance criteria

- **R1:** Given the released store, when I open the home page, then it reads `3 sản phẩm` and lists `Soda chanh`, `Dừa tươi` and `Hoa tươi`, each found on its category's page, by search, and able to be ordered.
- **R3:** Given a price changed in the admin pages after the release, when the migrations run again, then it keeps the new price.
- **R4:** Given a cart with `Bánh quy bơ` and `Soda chanh`, when the store is released and I reload, then only `Soda chanh` is left.
- **R5:** Given the released store, then the category links are `Nước uống`, `Trái cây` and `Làm vườn & Nông trại`, `Nước uống` offers only the `Nước có ga` filter, and `/c/do-an-vat` shows the not found page.
- **R6:** Given no pack on a deal, then `Ưu đãi` and `Xem ưu đãi` are nowhere on the home page. Given one pack on a deal, then both are there.
- **R7:** Given any store page, then the search box and the description read as above.
- **R8:** Given the home page at 390 and 1366 px, then the two new categories have their own color and icon, nothing scrolls sideways, and the accessibility checks pass.
- **R9:** Given the released store, when I open `Sản phẩm` and `Danh mục` in the admin pages, then only the three products, their three categories and their three subcategories are there, and `/p/banh-quy-bo` shows the not found page. Given an open order for `Bánh quy bơ`, then it still shows its lines and total, and can be cancelled. Given a product added before the release in `Đồ ăn vặt`, then it's still there, with its category.
- **R10:** Given the released store, then no product page has `Có thể bạn cũng thích`. Given a second product in `Trái cây`, then `Dừa tươi` shows it there.

## Open questions

None. Decided on 2027-01-01:

- **The soft drink** is `Soda chanh`, the store's existing lemon soda.
- **The other products** are deleted rather than hidden (R9).
- **The names, prices and stock of `Dừa tươi` and `Hoa tươi`** are placeholders. They can be changed in the admin pages at any time.
