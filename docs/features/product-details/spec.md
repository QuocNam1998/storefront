# product-details

> Add the mockups' `Thông tin` table to the product page: where each product comes from, its pack size and how to store it.

## Problem

Shoppers in a small grocery often ask where a product comes from and how to keep it once opened. The product page from [ui-redesign](../_archive/ui-redesign/spec.md) has room for this beside the description, as the mockups in `designs/` show, but the store has no origin or storage text yet. This feature was split out of ui-redesign (its R17) so the rest of the redesign could ship without waiting for that text.

Since then the catalog has moved into the database ([integrate-real-service](../_archive/integrate-real-service/spec.md)). Thy will enter each product's origin and storage text through the admin pages (a later feature), so the store has to show the text whenever a product has it, and look right when it doesn't.

## Goals

- The product page shows a `Thông tin` table with the product's origin, the chosen pack and how to store the product, as in the mockups.
- Each product's origin and storage text is product data kept in the database, ready for the admin pages to fill in.

## Non-goals

- Writing origin or storage text for the products. Thy enters it through the admin pages, and the admin pages are their own feature. Apart from R6, every product starts with none.
- Origin or storage per pack: each product has one of each, whichever pack is chosen.
- Showing origin or storage anywhere but the product page: tiles, cart, checkout, orders and search results stay as they are, and search doesn't match on them.
- Any other change to the product page, or to the catalog's products, packs or prices apart from R6.
- The product page's loading skeleton, error page and not found page stay as they are. The skeleton has no description card either.

## Changes to archived requirements

From ui-redesign:

- **R13** (desktop product page order): the `Mô tả sản phẩm` card gets the `Thông tin` card beside it, so the order becomes: ..., `Mô tả sản phẩm`, `Thông tin`, `Có thể bạn cũng thích`.

From integrate-real-service:

- **R27** (attributes never shown): a product's origin and storage text (R4) are shown on its product page (R1). They are product fields of their own, not attributes, so brand, SKU, barcode and every product and pack attribute stay hidden, and R27's acceptance example (attributes `{"origin": "Đà Lạt"}`) still changes nothing a shopper sees.
- **R3** (starting catalog): `Nước ép cam`'s description no longer ends with `Bảo quản lạnh.`, which becomes its storage text instead (R6).

## Requirements

- **R1.** The product page shows a table with three rows, label on the left and value on the right, divided by thin lines, as in the mockups:
  - `Xuất xứ`: where the product comes from
  - `Quy cách`: the chosen pack's label, which changes when another pack is chosen
  - `Bảo quản`: how to store the product.
- **R2.** Layout by width, using the product page breakpoint from ui-redesign R23:
  - **768 px and up:** the table sits in a card headed `Thông tin`, beside the `Mô tả sản phẩm` card, in the same style (white, bordered, rounded), with the two cards' tops lined up.
  - **Below 768 px:** the table sits under the description in a cream-tinted rounded box inside the description's white card, with no visible heading, as in `designs/Chi tiết sản phẩm@1x.png`.
- **R3.** A row whose text is empty is left out. `Quy cách` always has a value, so the table always shows, at least with that row.
- **R4.** Each product has an origin text and a storage text in the database, each empty unless set. A change to either shows on the product's page the next time it loads.
- **R5.** Screen readers read each value together with its label, and the automated accessibility checks pass on the product page at phone and desktop widths with all three rows showing. Nothing in the table can be focused or used, so keyboard use of the page doesn't change.
- **R6.** `Nước ép cam`'s description drops its last sentence, `Bảo quản lạnh.`, and the product's storage text is that sentence instead, so its page shows it once, in the `Bảo quản` row.

## Acceptance criteria

- **R1:** Given `Nước suối tinh khiết` with origin and storage text set and `Lốc 6 chai` chosen, then the table shows its `Xuất xứ` and `Bảo quản` text, and `Quy cách` reads `Lốc 6 chai`. When I choose another pack, then `Quy cách` reads that pack's label, and `Xuất xứ` and `Bảo quản` don't change.
- **R2:** Given a product page at 1280 px, then a card headed `Thông tin` sits to the right of the `Mô tả sản phẩm` card and its top lines up with that card's top. Given 412 px, then the table sits below the description, inside the description's white card, on a cream background, with no visible `Thông tin` heading. Neither width scrolls sideways.
- **R3:** Given a product with no origin and no storage text, then the table shows only `Quy cách`. Given one with origin text but no storage text, then it shows `Xuất xứ` and `Quy cách` and no `Bảo quản` row.
- **R4:** Given a freshly filled database, then every product's origin text is empty and every storage text is empty except `Nước ép cam`'s. When `Nước suối tinh khiết`'s origin is set to `Đà Lạt` in the database and its page is reloaded, then `Xuất xứ` reads `Đà Lạt`.
- **R5:** Given a product with all three rows at 1280 px and at 412 px, then a screen reader reads `Xuất xứ` with its value, and the same for each other row, and the accessibility checks report no violations. When I tab through the page, then focus moves through the same controls as before this feature.
- **R6:** Given `Nước ép cam`'s product page, then its description doesn't contain `Bảo quản lạnh`, and the `Bảo quản` row reads `Bảo quản lạnh`.

## Open questions

None. Resolved 2026-12-06:

- **R6 wording:** `Nước ép cam`'s storage text is Thy's sentence as written, without its full stop: `Bảo quản lạnh`.
- **Until the admin pages exist,** origin and storage text can only be set directly in the database, so in production every product but `Nước ép cam` shows only `Quy cách`. David accepted this: the feature ships now, and Thy fills the text in once admin ships.
