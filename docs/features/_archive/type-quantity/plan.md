# Plan: type-quantity

Spec: [spec.md](spec.md)

## Approach

All the steppers are one component, `QuantityStepper`, so the field goes there and every place gets it.

**The field.** The number becomes an `<input type="text" inputMode="numeric">` between − and +. While the shopper types, the stepper holds the text in one piece of state, `draft` (`null` when nothing is being typed), and the field shows `draft ?? value`. Text with anything but digits is ignored. Entering the field selects its text. A plain `type="number"` isn't used: it accepts `-`, `,` and `e`, and the scroll wheel changes it.

**When it takes effect.** One function, `commit`, runs on Enter and on blur. It clears `draft`, and calls `onChange` with the typed number unless that number is empty, below `min` or unchanged. `min` is already 1 on the product page and cart lines and 0 on tiles, which gives R6 without a new prop. Pressing `Thêm vào giỏ`, `Mua ngay`, − or + leaves the field first, so the typed number is in place before the press counts (R3, R4). Escape clears `draft` and lets the drawer close as today (R8).

**Limits.** Stock is the only one left, so `MAX_QTY` and `lineLimit` go, and their callers use `pack.stock` ([decision 0016](../../../decisions/0016-stock-is-the-only-quantity-limit.md)). The same 99 is also in the server's `changeCart`, in the SQL of `setLine` and `moveOldCart`, and in the check on `cart_items.qty`, which a migration loosens to 1 or more. A cart saved in the browser by the old store could never hold more than 99, so `isOldLine` keeps that bound as its own number.

`onChange` gets the number as typed. Both receivers already lower it to the limit: `change` in `src/store/cart.tsx`, and `ProductPage` when it works out `qty`. Cart lines and tiles already show the stock message when a line holds all the stock. `ProductPage` shows it only when the cart holds all the stock, so it gets one more case: the wanted quantity is above what's left (R5). − needs no code of its own: it takes one off the number shown, which is already the lowered one, and that goes through the same `onChange`, which also brings a line above stock down to it.

**Stock on the product page.** The line that shows `STOCK_TEXT` today also shows `Còn N trong kho` when there is any (R10). The page already has the chosen pack's `stock`. Tiles keep using `STOCK_TEXT` alone.

**Width.** The field's width follows its number of digits, never narrower than today (R9).

**Screen readers.** The number is announced today through `aria-live`, which doesn't work on a field's value. A visually hidden copy of `value` keeps that announcement. It also keeps the stepper's text as `3 trong giỏ`, so the existing tests that read it still hold.

**Focus on a tile.** A typed 0 removes the stepper, so `ProductTile` moves focus to `Thêm vào giỏ`, as it does for −. If the shopper left the field for another control on the page, the tile must not pull focus back, so its `onBlur` also clears `refocus` in that case.

No new component, prop, token or dependency. `QuantityStepper`'s `max` loses its default of 99, since every caller passes one.

## Files

| File | Change |
|---|---|
| `src/components/QuantityStepper.tsx` | The field, `draft`, `commit`, Escape, and the hidden announced number |
| `src/components/ProductTile.tsx` | The tile can't grow past its column for a long number (R9), and `onBlur` also clears `refocus` when focus went to another control |
| `src/views/ProductPage.tsx` | `Còn N trong kho`, `pack.stock` as the limit, and the stock message also when the wanted quantity was lowered to what's left |
| `src/components/SiteChrome.tsx` | Found while building: the cart count's circle widens for numbers over 99, and the phone header keeps one row with them (R9) |
| `src/app/(store)/layout.tsx`, `src/index.css` | Found while building: the stock message moves into the phone's bottom bar, where the stepper is, so the page leaves 1rem more room under the footer and below focused controls (R5) |
| `src/lib/store.ts` | `MAX_QTY` and `lineLimit` removed |
| `src/store/cart.tsx`, `src/components/CartLineRow.tsx`, `src/components/ProductTile.tsx` | `pack.stock` instead of `lineLimit` |
| `src/lib/carts.ts`, `src/lib/actions.ts` | No 99 in `setLine`, `moveOldCart` or `changeCart` |
| `db/migrations/0005_no_quantity_limit.sql` | New, because the table's own check refuses more than 99: `cart_items.qty` only has to be 1 or more |
| `docs/decisions/0016-stock-is-the-only-quantity-limit.md` | New: why 99 went. Written with this plan, accepted when David approves it |
| `src/store/cart.test.tsx`, `src/lib/carts.test.ts` | The tests for 99 become tests for more than 99 |
| `src/components/QuantityStepper.test.tsx` | New: the field's rules, beside the file under test |
| `src/components/ProductTile.test.tsx` | Typing on a tile, 0 included |
| `e2e/browse.spec.ts`, `e2e/database.spec.ts`, `e2e/maintenance-database.spec.ts` | Browser tests below |
| `docs/architecture.md`, `README.md` | Last step: the quantity stepper can be typed in, the product page shows the stock count, and carts are capped at stock only |
| `CHANGELOG.md`, `package.json` | 0.6.0, a minor version because shoppers get something new |

## Steps

- [x] **1. Drop the limit of 99.** Migration, server, cart and store rules, with their tests (R11).
- [x] **2. The field.** Change `QuantityStepper.tsx` and add `QuantityStepper.test.tsx` (R1, R2, R3, R6, R8).
- [x] **3. Tiles.** Change `ProductTile.tsx` and add its tests (R1, R6).
- [x] **4. Product page.** Show the stock count (R10) and the stock message when a typed number is lowered (R5), and check that both add buttons take a number typed just before (R4).
- [x] **5. Browser tests** for R1 to R11, as listed below.
- [x] **6. Visual check** with the storefront-ui skill at 390 and 1366 px: product page, tile, drawer, cart panel and `/cart`, with the field at rest and focused, at 1 and at 12345 (R8, R9, R10).
- [x] **7. Docs and version.** Update `docs/architecture.md`, `README.md`, `CHANGELOG.md` and `package.json`, then run the full checks.

## Tests

| Req | Proved by |
|---|---|
| R1 | `browse.spec.ts`: type, then press +, on the product page, a tile, the cart panel, the drawer and `/cart` |
| R2 | `QuantityStepper.test.tsx`: letters, `-` and `,` are ignored, `inputmode` is `numeric`. `browse.spec.ts`: typing replaces the number, and on the phone project the field's text is at least 16 px, the size below which iPhones zoom in |
| R3 | `QuantityStepper.test.tsx`: no change while typing, one on Enter, one on blur, none twice. `browse.spec.ts`: the add button's price follows |
| R4 | `browse.spec.ts`: type, then press `Thêm vào giỏ` at once. The same with `Mua ngay` |
| R5 | `database.spec.ts`: 5 left on a cart line, a tile and the product page, and 3 of 5 already in the cart. − after a lowered number, − straight after typing, and − on a line and a tile of 8 with 5 left. `QuantityStepper.test.tsx`: − stops at `min` |
| R6 | `QuantityStepper.test.tsx`: empty and 0. `ProductTile.test.tsx`: 0 removes the line, focus goes to the add button, and isn't pulled back from another control |
| R7 | `database.spec.ts`, beside the refused-change test: the number goes back and the message shows. `maintenance-database.spec.ts`: typing opens the maintenance page |
| R8 | `browse.spec.ts`: Tab order, focus kept after Enter, Escape in the drawer. The visual check covers the ring |
| R9 | Existing stepper, sideways-scroll and accessibility tests, and the visual check. `database.spec.ts`: no sideways scroll with 12345 in the cart |
| R10 | `database.spec.ts`: 100, 10 and 0 left, choosing another pack, and 3 of 5 already in the cart |
| R11 | `carts.test.ts`: `setLine` holds 150 of 500. `cart.test.tsx`: adding past 99 asks for the full number. `database.spec.ts`: type 150, reload, press +, order 151, 349 left. It replaces the check that a line stops at 99 |

## Risks

- **Slightly larger number on phones.** iPhones zoom in on a field whose text is under 16 px, and cart lines and tiles use 14 px today. To meet R2, the number there becomes 16 px at phone width. The stepper's own size doesn't change. This is the one visible difference from R9.
- **+ pressed straight after typing.** It must add to the typed number, not the old one. The cart shows a change at once, so it should, and the R1 browser test checks it on cart lines and tiles.
- **Very large orders.** An order's money columns hold up to 2.147.483.647 ₫, so an order above that can't be saved. At today's highest price, 220.000 ₫, that takes more than 9.700 of one pack, and every pack started with 100 or fewer. This plan leaves it.
- **One shopper can take all the stock** of a pack in one cash-on-delivery order. With 99 gone, only cancelling the order in the admin pages gets it back.
- **The migration runs before the new version is live.** That's safe: the version before it never saves more than 99.
- **iPhone behaviour** isn't tested on a real device. The tests run Chromium at phone size and check the text size and keypad setting only.
