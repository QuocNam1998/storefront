# 15-stepper-hover-covers-border

> Hovering the − or + button of a quantity stepper fills that button's square with the page's cream colour. The square covers that end of the stepper's border and rounded corners, so the stepper looks cut off. While a button is hovered, the stepper's border and corners should stay whole, and the hovered button should still look hovered.

Fix branch: `fix/15-stepper-hover-covers-border`, off `develop`.

This restores no numbered requirement: no archived spec describes the stepper's border or how its buttons look when hovered. The stepper's places and behaviour come from [grocery-store](../_archive/grocery-store/spec.md) R15 and R16, [ui-redesign](../_archive/ui-redesign/spec.md) R10, R11, R13 and R19, and [integrate-real-service](../_archive/integrate-real-service/spec.md) R6. This fix must leave all of them unchanged.

## Symptom

GitHub issue: [#15](https://github.com/QuocNam1998/storefront/issues/15)

On the product page, a shopper moves the pointer over the stepper's + button. That end of the stepper turns the page's cream colour, with square corners. Its border and rounded corners disappear, and the + seems to sit outside the white stepper. The same happens to − when it can be pressed.

Reported by David with a screenshot from `pnpm dev`. Reproduced on 2026-12-05 on `pnpm dev`, in Chromium at 1280 × 900, on `/p/nuoc-suoi-tinh-khiet`. Only the product page stepper was checked. The cart line steppers and the green tile control use the same component, but whether they show the same thing hasn't been checked.

## Steps to reproduce

- **Environment:** `pnpm dev` (http://localhost:5173), Chrome or Chromium, desktop width (1280 px). It hasn't been tried on the built store or at phone width.
- **Starting state:** any cart, including an empty one. Saved orders and the date make no difference.
- **Steps:**
  1. Open `/p/nuoc-suoi-tinh-khiet`.
  2. Move the pointer over + in the `Số lượng` stepper beside the add button, and leave it there.
  3. Press + once so the quantity is 2, then move the pointer over −.

## Expected vs actual

| | Expected | Actual |
|---|---|---|
| Stepper border while + or − is hovered | Whole all the way round, rounded corners included | Missing at the hovered end. That end's corners are square and the colour of the page |
| Hovered + or − | Looks different from when it isn't hovered, and stays inside the stepper | Fills a cream square that covers the stepper's border |
| − at quantity 1 (can't be pressed), hovered | No change, as today | No change |

## Requirements

- **R1.** While the pointer is over − or + on any quantity stepper, the stepper's border and all four rounded corners stay fully visible, in the same colour as when nothing is hovered. This covers the product page stepper (desktop, and the bottom bar at phone width), cart line steppers (cart drawer, desktop cart panel, cart page), and a product tile's green `N trong giỏ` control.
- **R2.** A − or + that can be pressed still looks different while hovered, so the shopper can tell it reacts to the pointer.
- **R3.** A − or + that can't be pressed (− at the lowest quantity, + at 99 or at what's left in stock) looks the same whether hovered or not, and stays faded as today ([integrate-real-service](../_archive/integrate-real-service/spec.md) R6).
- **R4.** When nothing is hovered, every stepper looks as it does today: size, colours, border, corners, the number and `trong giỏ` on tiles at desktop width.
- **R5.** The steppers work as today: − and + change the quantity by one within their limits, a button that can't be pressed stays reachable with the keyboard, and focus shows the green focus ring ([ui-redesign](../_archive/ui-redesign/spec.md) R22).

## Acceptance criteria

- **R1:** Given `pnpm dev` in Chromium at 1280 px on `/p/nuoc-suoi-tinh-khiet` with quantity 1, when the pointer rests on + (and, at quantity 2, on −), then the stepper's border is whole and its corners are rounded at both ends. The same holds with the pointer on − and + of a cart line in the drawer, the cart panel and on `/cart`, of a tile's green control, and of the product page's bottom bar at 390 px.
- **R2:** Given each stepper in R1 with a button that can be pressed, when the pointer moves onto it, then that button's look differs from when the pointer is away.
- **R3:** Given the product page stepper at quantity 1, when the pointer rests on −, then − looks the same as with the pointer away. Given a cart line at a pack's stock limit, then its + looks the same hovered or not.
- **R4:** Given the visual check (storefront-ui skill) of the product page, a tile with its pack in the cart, the cart drawer, the cart panel and `/cart` at 390 and 1280 px with nothing hovered, then each stepper looks as it did before the fix.
- **R5:** Given the existing unit and browser tests for the steppers (`ProductTile.test.tsx`, the cart and product page browser tests), then they pass unchanged.

## Open questions

None. Resolved 2026-12-05 with David:

- **Which steppers:** all three: the product page, cart lines, and the tile's green control.
- **Expected look:** the border and corners stay visible, and a hovered button still shows it's hovered. David suggests making the hover colour fainter as the fix; that choice goes in the plan.
- **Issue:** created as #15 for this spec.
