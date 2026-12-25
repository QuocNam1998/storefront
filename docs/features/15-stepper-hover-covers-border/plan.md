# Plan: 15-stepper-hover-covers-border

Spec: [spec.md](spec.md)

## Approach

**Root cause.** Each − and + button in `QuantityStepper` is a square exactly as tall as the whole stepper, border included: on the product page the stepper is 48 px tall with a 1 px border, and each button is 48 × 48 px at the same top. So the buttons sit over the stepper's top and bottom border. Their corners are square and the stepper doesn't clip them, so they also stick out past its rounded corners. When nothing is hovered the buttons are transparent, so no one sees this. On hover they get a background: cream on the white stepper (the same cream as the page, so the covered border and corners blend into the page), and dark green on the tile's green control. Measured on `pnpm dev` at 1280 px on 2026-12-05. The hover rules only apply on devices with a mouse (`@media (hover: hover)`), so touch phones never show the bug.

**Fix.** Hovering fades the button instead of giving it a background, as David suggested ("reduce its opacity"): `hover:opacity-70` in place of `hover:bg-secondary` and `hover:bg-sea-deep`. A button with no background can't cover the border, whatever its size. Tried in the browser on 2026-12-05 by swapping the hover style on the product page stepper, then comparing screenshots of the stepper's top and bottom edges and its four corners with + hovered and not hovered:

| Hover style | Edges unchanged on + hover | + looks hovered | − at 1 unchanged on hover |
|---|---|---|---|
| Today (cream background) | no: top, bottom and both right corners change | yes | yes |
| Cream background at 50% | no: the same four change | yes | yes |
| No background, button at 70% opacity | yes, all six | yes | yes |

A fainter background still paints over the border, so it can't meet R1. Fading the button can.

*(Added during implementation, 2026-12-05.)* That table came from the headed browser the Playwright MCP tools drive. The headless Chromium that runs the browser tests repaints a few smoothed pixels on the border's curve 1 or 2 levels lighter (out of 255) once a hovered button fades, on the steppers where − can't be pressed. That's invisible. A fill over the border moved pixels by about 8 to 24 levels on the white stepper and about 17 on the green one. So the test counts an edge as changed only when a colour channel moves by more than 4 levels (step 4, David's choice).

Buttons that can't be pressed already fade to 40% and drop their hover background. They keep 40% when hovered (`aria-disabled:hover:opacity-40`), so hovering them changes nothing (R3). `transition-colors` becomes `transition-opacity` so the fade stays as soft as today's colour change. Under reduced motion the site already turns off animations.

**Reuse.** Only `src/components/QuantityStepper.tsx` changes, and that fixes every stepper: the product page and its phone bottom bar, cart lines (`CartLineRow`, used by the drawer, the cart panel and the cart page), and the tile's green control (`ProductTile`). No new component, token or dependency. The opacity is a Tailwind class, like the 40% fade already in use. The browser test uses Playwright's screenshots and decodes them in the page it's testing (the browser's own image decoding and a canvas), so it adds no image library and no saved reference images.

## Files

| File | Change |
|---|---|
| `src/components/QuantityStepper.tsx` | In the button classes: `transition-colors` → `transition-opacity`; `hover:bg-sea-deep` and `hover:bg-secondary` → one `hover:opacity-70`; `aria-disabled:hover:bg-transparent` → `aria-disabled:hover:opacity-40`. Nothing else |
| `e2e/browse.spec.ts` | One new test for R1 to R3, and a small function beside it that screenshots a stepper's top and bottom edges and four corners. The test checks several steppers, so the function has more than one caller. Step 4 adds a function that decodes two screenshots in the page and returns the largest colour difference between them, used for the edges, the hovered button and the − that can't be pressed |

`docs/architecture.md` stays true: it names the quantity stepper and its green variant but says nothing about hover. No decision record: the choice touches one component's hover style, and the evidence is in Approach.

## Steps

- [x] **1. Regression test (fails today).** In `e2e/browse.spec.ts`, add `hovering − or + on a quantity stepper leaves its border and corners whole` (R1, R2, R3). Skip it in the `mobile-chromium` project (`isMobile`), because touch devices never show hover. Beside it, add a function that takes the page and a stepper group, then screenshots its top and bottom 2 px strips and its four 10 × 10 px corners with animations off. The test compares those screenshots with the pointer away and resting on each button:
  - product page `/p/nuoc-suoi-tinh-khiet` at desktop width: hover + at quantity 1, then − at quantity 2: edges unchanged (R1), and the hovered button's own screenshot differs (R2)
  - the same page at quantity 1: hovering − (can't be pressed) leaves the − screenshot unchanged (R3)
  - after adding to the cart: the tile's green control on `/`, the cart line in the desktop cart panel, in the drawer and on `/cart`: edges unchanged on + and − hover (R1)
  - the product page at a 390 × 844 viewport in the desktop project (the bottom bar's stepper): edges unchanged on + hover (R1)
  
  Run it against the built store and confirm it fails on the current code at the product page edges.
- [x] **2. Fade on hover.** Make the class changes in `QuantityStepper.tsx` listed under Files (R1, R2, R3, R4). The test from step 1 now passes. `pnpm lint` is clean.
- [x] **3. Nothing else changed.** Run `pnpm check` (unit tests, browser tests, lint, build). The existing stepper tests in `ProductTile.test.tsx`, `browse.spec.ts`, `checkout.spec.ts` and `database.spec.ts` pass unchanged (R5). Do the storefront-ui visual check at 390 and 1280 px with nothing hovered: the product page, a tile with its pack in the cart, the drawer, the cart panel and `/cart`. Every stepper looks as before (R4). Also look at the + hover fade in the screenshots, on white and on green (R2).
- [x] **4. Allow rendering noise in the regression test.** *(Added 2026-12-05, David's choice. Done before step 2 is ticked, because step 2 needs the test to pass.)* In the step 1 test, stop comparing screenshot bytes. Decode each pair in the page and compare pixels: an edge counts as changed when any colour channel moves by more than 4 levels (R1). The hovered button must still change by more than 4 (R2), and the − that can't be pressed by 4 or less (R3). Confirm the test still fails on the code before step 2 at every stepper, then passes with step 2's change.
- [x] **5. Cover the rest of the R1 and R3 acceptance criteria.** *(Added 2026-12-05 after `/verify`, David's choice.)* In the step 1 test:
  - press + once in the cart panel before checking the cart lines, so the panel, the drawer and `/cart` hold 2 and the test hovers both − and + there (R1)
  - add `Nước dừa đóng hộp` (`Hộp 330 ml`, 5 in the starting catalog) to the cart at its full stock from its product page, then on `/cart` check that its + can't be pressed and looks the same hovered or not (R3)
  
  Checking that a button looks the same hovered now has two callers (− at 1 and + at the stock limit), so it becomes a small function beside the others. Confirm the new R1 checks fail on the code before step 2, then pass with it. The R3 check passes on both, because R3 keeps behaviour the store already had.

## Tests

| Req | Proved by |
|---|---|
| R1 | New browser test (steps 1 and 4): no colour on the stepper's edges and corners moves by more than 4 levels between the pointer away and resting on − or +, on the product page (1280 and 390 px), the tile control, and cart lines holding 2 in the cart panel, the drawer and `/cart` (step 5) |
| R2 | New browser test: a button that can be pressed looks different hovered. Step 3's visual check confirms the fade is visible on white and on green |
| R3 | New browser test: − at quantity 1, and + on a cart line at its pack's stock limit (step 5), look the same hovered or not. The existing stock-limit tests in `database.spec.ts` still find + disabled |
| R4 | Step 3's visual check with nothing hovered. The only change is to hover classes |
| R5 | Existing tests, unchanged: `ProductTile.test.tsx` (limits, focus kept), `browse.spec.ts` (tile control, cart panel, product page quantity), `checkout.spec.ts`, `database.spec.ts` (stock limits). The axe checks in the browser tests cover the focus ring and contrast |

## Risks

- **A stale server makes the test pass or fail for the wrong reason.** A `pnpm dev` server was running on 5173 while this plan was written. The browser tests reuse whatever is on 5173 outside CI, so they would test the dev server, not a fresh build. Stop it before step 1 (see the e2e-reuses-dev-server memory).
- **Rendering noise.** Headless Chromium repaints some smoothed border pixels by 1 or 2 levels when a button fades (seen 2026-12-05). The 4-level allowance covers that and stays well below the 8 levels or more that a fill over the border causes. If another browser version adds more noise, the test fails at an edge with a small number. Read the reported difference before changing the allowance.
- **Screenshot comparisons depend on everything staying still.** The cart count, a toast or a scroll between the two screenshots could change a strip. The clips cover only the stepper's own edges, animations are off, and both screenshots are taken from the same scroll position. If it's still flaky, compare a single pixel row instead of a 2 px strip.
- **Which opacity rule wins for a button that can't be pressed and is hovered.** Both 40% and 70% apply then. `aria-disabled:hover:opacity-40` is meant to win, and step 1's R3 check proves it does in the built CSS.
- **A fainter + on the green tile control.** At 70% the white + on green still contrasts well, but no automated check covers it. Step 3's visual check does.
- **Phones aren't tested with touch.** The Pixel 7 project can't hover, so R1 at 390 px is checked in the desktop project at that size. That matches the bug: it only shows with a mouse.
