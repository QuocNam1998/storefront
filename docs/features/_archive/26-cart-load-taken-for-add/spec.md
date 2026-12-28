# 26-cart-load-taken-for-add

> A browser test that adds a product and then opens another page sometimes loses that product, because it moves on before the add is answered. These tests should always wait for the add itself, so they pass whenever the store is right.

Fix branch: `chore/archive-15-stepper-hover-covers-border`, inside PR [#25](https://github.com/QuocNam1998/storefront/pull/25), because that's the PR whose CI failed (David's rule for CI fixes). It doesn't use the usual `fix/` branch. #25 only changes docs, so it didn't bring the problem in.

This restores no numbered requirement: the store behaves as specified, and shoppers see no change. Only the browser tests change.

## Symptom

GitHub issue: [#26](https://github.com/QuocNam1998/storefront/issues/26)

- CI on PR #25 ([run 52213575347](https://github.com/QuocNam1998/storefront/actions/runs/52213575347/job/161462886522)) failed one test in `e2e/checkout.spec.ts`, "a shopper orders one product from a tile and one from its product page", at desktop size. The order held `1 × Nước suối tinh khiết` but not `1 × Bánh quy bơ`, the product added first.
- The other `check` run on the same commit passed.
- The failed run's recording shows the add from the tile cancelled by the browser as the test opened the next page. The only answer the test had received by then was to the page's own cart load.

## Steps to reproduce

- **Environment:** the built store (`pnpm build && pnpm start --port 5173`), Chromium at desktop size. Seen on CI (GitHub Actions `ubuntu-latest`) and on David's Mac. Date and time zone make no difference.
- **Starting state:** a fresh browser with an empty cart and no orders.
- **Steps:**
  1. Open `/c/do-an-vat`, and press add on the `Bánh quy bơ` tile before the page has sent its own cart load.
  2. Wait for the answer the way the test does, then open `/p/nuoc-suoi-tinh-khiet`.
  3. Choose `Lốc 6 chai`, add it to the cart, and order it.
- **To make it happen often:** hold the page's own cart load back by 150 ms. On 2026-12-28 the test then failed 3 times out of 10 on David's Mac.

The failure is random. One passing run doesn't show it's gone.

## Expected vs actual

| | Expected | Actual |
|---|---|---|
| What the test waits for after pressing add | The answer to the add | Sometimes the answer to the page's own cart load |
| The order | `1 × Bánh quy bơ` and `1 × Nước suối tinh khiết`, 137.000 ₫ | Sometimes only `1 × Nước suối tinh khiết`, 48.000 ₫ |

## Requirements

- **R1.** A browser test that waits for the server to answer a cart change waits for the answer to that change, never to the page's own cart load, whichever of the two is sent first.
- **R2.** This holds for every test that waits this way: in `e2e/checkout.spec.ts` (the test above), `e2e/browse.spec.ts` (hovering the stepper) and `e2e/database.spec.ts` (integrate-real-service R8, R20 and R22). What each of them checks stays the same.
- **R3.** Nothing a shopper sees changes. Every other unit and browser test passes unchanged.

## Acceptance criteria

- **R1:** Given a fresh browser on `/c/do-an-vat` whose own cart load is held back by 150 ms, when the test adds `Bánh quy bơ` from its tile, waits for the answer, and orders `Nước suối tinh khiết` (`Lốc 6 chai`) from its product page, then the order holds both products and totals 137.000 ₫, 20 times in a row.
- **R2:** Given the tests named in R2, when they run with nothing in them changed, then they pass.
- **R3:** Given `pnpm check`, then every test, lint and the build pass, and no file under `src/` changed. Given PR #25 after the fix, then its CI passes.

## Open questions

None. Resolved 2026-12-28 with David:

- **Issue and branch:** [#26](https://github.com/QuocNam1998/storefront/issues/26), fixed inside PR #25.
