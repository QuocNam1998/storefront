# Plan: type-quantity

Spec: [spec.md](spec.md)

## Approach

All the steppers are one component, `QuantityStepper`, so the field goes there and every place gets it.

**The field.** The number becomes an `<input type="text" inputMode="numeric">` between − and +. While the shopper types, the stepper holds the text in one piece of state, `draft` (`null` when nothing is being typed), and the field shows `draft ?? value`. Text with anything but digits is ignored. Entering the field selects its text. A plain `type="number"` isn't used: it accepts `-`, `,` and `e`, and the scroll wheel changes it.

**When it takes effect.** One function, `commit`, runs on Enter and on blur. It clears `draft`, and calls `onChange` with the typed number unless that number is empty, below `min` or unchanged. `min` is already 1 on the product page and cart lines and 0 on tiles, which gives R6 without a new prop. Pressing `Thêm vào giỏ`, `Mua ngay`, − or + leaves the field first, so the typed number is in place before the press counts (R3, R4). Escape clears `draft` and lets the drawer close as today (R8).

**Limits.** `onChange` gets the number as typed. Both receivers already lower it: `change` in `src/store/cart.tsx` with `lineLimit`, and `ProductPage` when it works out `qty`. Cart lines and tiles already show the stock message when a line holds all the stock. `ProductPage` shows it only when the cart holds all the stock, so it gets one more case: the wanted quantity is above what's left, and stock rather than 99 is why (R5).

**Screen readers.** The number is announced today through `aria-live`, which doesn't work on a field's value. A visually hidden copy of `value` keeps that announcement. It also keeps the stepper's text as `3 trong giỏ`, so the existing tests that read it still hold.

**Focus on a tile.** A typed 0 removes the stepper, so `ProductTile` moves focus to `Thêm vào giỏ`, as it does for −. If the shopper left the field for another control on the page, the tile must not pull focus back, so its `onBlur` also clears `refocus` in that case.

No new component, prop, token or dependency, no server change, and no decision record: the choices touch one component.

## Files

| File | Change |
|---|---|
| `src/components/QuantityStepper.tsx` | The field, `draft`, `commit`, Escape, and the hidden announced number |
| `src/components/ProductTile.tsx` | `onBlur` also clears `refocus` when focus went to another control |
| `src/views/ProductPage.tsx` | The stock message also shows when the wanted quantity was lowered to what's left |
| `src/components/QuantityStepper.test.tsx` | New: the field's rules, beside the file under test |
| `src/components/ProductTile.test.tsx` | Typing on a tile, 0 included |
| `e2e/browse.spec.ts`, `e2e/database.spec.ts`, `e2e/maintenance-database.spec.ts` | Browser tests below |
| `docs/architecture.md` | Last step: the quantity stepper can be typed in |
| `CHANGELOG.md`, `package.json` | 0.6.0, a minor version because shoppers get something new |

## Steps

- [ ] **1. The field.** Change `QuantityStepper.tsx` and add `QuantityStepper.test.tsx` (R1, R2, R3, R6, R8).
- [ ] **2. Tiles.** Change `ProductTile.tsx` and add its tests (R1, R6).
- [ ] **3. Product page.** Show the stock message when a typed number is lowered (R5), and check that both add buttons take a number typed just before (R4).
- [ ] **4. Browser tests** for R1 to R9, as listed below.
- [ ] **5. Visual check** with the storefront-ui skill at 390 and 1366 px: product page, tile, drawer, cart panel and `/cart`, with the field at rest and focused (R8, R9).
- [ ] **6. Docs and version.** Update `docs/architecture.md`, `CHANGELOG.md` and `package.json`, then run the full checks.

## Tests

| Req | Proved by |
|---|---|
| R1 | `browse.spec.ts`: type, then press +, on the product page, a tile, the cart panel, the drawer and `/cart` |
| R2 | `QuantityStepper.test.tsx`: letters, `-` and `,` are ignored, `inputmode` is `numeric`. `browse.spec.ts`: typing replaces the number, and on the phone project the field's text is at least 16 px, the size below which iPhones zoom in |
| R3 | `QuantityStepper.test.tsx`: no change while typing, one on Enter, one on blur, none twice. `browse.spec.ts`: the add button's price follows |
| R4 | `browse.spec.ts`: type, then press `Thêm vào giỏ` at once. The same with `Mua ngay` |
| R5 | `database.spec.ts`: 5 left on a cart line, a tile and the product page, 3 of 5 already in the cart, and 99 with plenty left |
| R6 | `QuantityStepper.test.tsx`: empty and 0. `ProductTile.test.tsx`: 0 removes the line, focus goes to the add button, and isn't pulled back from another control |
| R7 | `database.spec.ts`, beside the refused-change test: the number goes back and the message shows. `maintenance-database.spec.ts`: typing opens the maintenance page |
| R8 | `browse.spec.ts`: Tab order, focus kept after Enter, Escape in the drawer. The visual check covers the ring |
| R9 | Existing stepper, sideways-scroll and accessibility tests, and the visual check |

## Risks

- **Slightly larger number on phones.** iPhones zoom in on a field whose text is under 16 px, and cart lines and tiles use 14 px today. To meet R2, the number there becomes 16 px at phone width. The stepper's own size doesn't change. This is the one visible difference from R9.
- **+ pressed straight after typing.** It must add to the typed number, not the old one. The cart shows a change at once, so it should, and the R1 browser test checks it on cart lines and tiles.
- **iPhone behaviour** isn't tested on a real device. The tests run Chromium at phone size and check the text size and keypad setting only.
