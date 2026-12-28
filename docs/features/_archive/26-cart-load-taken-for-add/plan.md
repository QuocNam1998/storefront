# Plan: 26-cart-load-taken-for-add

Spec: [spec.md](spec.md)

## Approach

**Root cause.** Once a page has started up, it sends a request of its own to load the cart (`loadCart`, from `src/store/cart.tsx`). Adding a product sends another (`changeCart`). Both are server action POSTs to the page's address with a `next-action` header. `answered()` in `e2e/shopper.ts` waits for the next such request and assumes the cart load has already gone out. When it hasn't, `answered()` returns the load's answer. The test opens the next page, and the browser cancels the add.

The failed CI run's trace shows that order:

| Time in the trace | What happened |
|---|---|
| 34402 ms | The test starts waiting and presses add |
| 34453 ms | The page sends its cart load, which is answered |
| 34541 ms | The page sends the add |
| 34558 ms | The test opens the next page, and the add ends in `net::ERR_ABORTED` |

**Fix (test helper only).** `answered()` skips the cart load, which it recognises by its body. With no old cart to move, the page sends `["$undefined"]`: one argument with no value. A cart change sends the pack and quantity (`[4,1]`), and an order sends the form. The tests that use `answered()` then need no change (R2), and nothing in `src/` changes (R3).

Tried on 2026-12-28 in a throwaway copy, with the cart load held back by 150 ms: the failing test passed 7 of 10 runs with the current helper, and 10 of 10 with the fix.

**Not chosen:** having each test wait for the cart button's count before it presses add. That also works, but it has to be remembered in every test, now and later.

## Files

| File | Change |
|---|---|
| `e2e/checkout.spec.ts` | One new test, beside the one that failed. It holds the page's cart load until add has been pressed, then expects the answer from `answered()` to belong to the add. The order of the two requests is fixed, so it doesn't depend on timing |
| `e2e/shopper.ts` | `answered()` also requires that the request isn't the cart load. Its comment is updated: it now says the load goes out early, which isn't always true |

No new file, helper or dependency, and no decision record: this only affects one test helper. `docs/architecture.md` doesn't describe it and stays true.

## Steps

Work on `chore/archive-15-stepper-hover-covers-border`, PR #25's branch.

- [x] **1. Regression test.** Add the new test to `e2e/checkout.spec.ts`. Run it 10 times on the current helper and confirm it fails every time because the answer belongs to the cart load. (R1)
- [x] **2. Fix.** Change `answered()` and its comment. The new test passes 20 times in a row. (R1, R2)
- [x] **3. The reported failure.** With the cart load held back by 150 ms in a throwaway copy, "a shopper orders one product from a tile and one from its product page" passes 20 times in a row. (R1)
- [x] **4. Check.** Run `pnpm check`. Confirm nothing under `src/` changed. (R2, R3)
- [x] **5. CI.** Commit and push to PR #25, naming its failed check and issue #26, and confirm its CI passes. (R3)

## Tests

| Requirement | Proved by |
|---|---|
| R1 | `checkout.spec.ts` (new test), and step 3's 20 runs of the test that failed |
| R2 | The tests that use `answered()` in `checkout.spec.ts`, `browse.spec.ts` and `database.spec.ts`, unchanged, in `pnpm check` |
| R3 | `pnpm check`, no `src/` file in the diff, and CI on PR #25 |

## Risks

- **The body's format belongs to Next.js.** If an update changes how it writes a missing argument, `answered()` could take the load for the add again. The new test would then fail every time, instead of another test failing now and then.
- **A test with an old cart in the browser.** Its load carries that cart, so `answered()` wouldn't recognise it. No test does both today.
