# 12-db-down-test-flaky

> The browser tests for a database that refuses connections fail at random on CI, because the database the tests turn off isn't always refused. While a test has the database turned off, every connection to it should be refused, on every run, so those tests pass whenever the store is right.

Fix branch: `feature/integrate-real-service`, inside PR [#11](https://github.com/QuocNam1998/storefront/pull/11), because #11 brought the tests in and shouldn't ship them failing (David's rule for CI fixes). It doesn't use the usual `fix/` branch.

Keeps [integrate-real-service](../integrate-real-service/spec.md) R15 testable: "When the failure is known within 300 ms of the request (for example, the database refuses the connection), the page answers with a server error status." Shoppers see no change. Only the browser tests change.

## Symptom

GitHub issue: [#12](https://github.com/QuocNam1998/storefront/issues/12)

- CI on PR #11 ([run 46613465579](https://github.com/QuocNam1998/storefront/actions/runs/46613465579/job/142524337626?pr=11)) failed two of the three R15 tests in `e2e/loading.spec.ts`, "a database that refuses connections": `/` and `/c/nuoc-uong` answered 200 where the test expects 5xx. `/p/nuoc-suoi-tinh-khiet` passed in the same run, and every other test passed (330 passed, 2 failed, 9 skipped).
- The same tests pass on David's Mac.
- With the database turned off, the store sometimes takes longer than 300 ms to learn it can't reach the database. A page then sends its skeleton with a 200, then the error page once the 10 s limit runs out (R32's path), instead of the error page with a 5xx (R15's).

## Steps to reproduce

- **Environment:** CI (GitHub Actions `ubuntu-latest`, Node 22, its Postgres 17 service), the built store (`pnpm build && pnpm start --port 5173`), Chromium at desktop size (the `database` Playwright project). The cart, saved orders, date and time zone make no difference.
- **Starting state:** the test database as each run rebuilds it, after the other browser tests have run.
- **Steps:**
  1. Push to PR #11, or run `pnpm test:e2e` on Linux.
  2. Look at the three R15 tests, "a database that refuses connections".
- **Timing seen without the browser** (2026-12-01, Linux in a `node:22` container, the store's database client and settings, the tests' proxy between it and Postgres): with the database turned off, the page's three catalog reads failed after **2 ms, 527 ms and 105 ms** in three rounds. Anything over 300 ms makes a page take the skeleton path.

The failure is random. One passing run doesn't show it's gone.

## Expected vs actual

| | Expected | Actual |
|---|---|---|
| A connection to the database while a test has turned it off | Refused, every time | Sometimes refused, sometimes accepted and then closed |
| How long the store takes to learn the database is off | A few ms, every time | Usually a few ms, sometimes more than 300 ms (527 ms seen) |
| Status of `/`, `/c/nuoc-uong`, `/p/nuoc-suoi-tinh-khiet` with the database off | 5xx on every run | 5xx on some runs, 200 on others |
| The same tests on macOS | Pass | Pass |

## Requirements

- **R1.** While a browser test has the database turned off, every connection to it is refused, on macOS and on Linux, however many connections are tried and however quickly.
- **R2.** The three R15 tests ("a database that refuses connections": `/`, `/c/nuoc-uong`, `/p/nuoc-suoi-tinh-khiet`) and the error page test beside them pass on every run, locally and on CI. Each still checks a 5xx status, the error page with header and footer, `noindex`, and `Thử lại` loading the page once the database is back.
- **R3.** When a test turns the database back on, the store connects again and pages load normally, as today.
- **R4.** The other ways the tests change the database work as today: slow answers, an answer that comes and then a dropped connection, and no answer at all. Their tests in `e2e/loading.spec.ts` pass unchanged.
- **R5.** Nothing a shopper sees changes. Every other unit and browser test passes unchanged.

## Acceptance criteria

- **R1:** Given the browser tests' database turned off, when a connection to it is opened 20 times in a row, then every one is refused, none accepted and then closed. Given it turned back on, then a connection is accepted and can read from the database.
- **R2:** Given the built store and the test database on David's Mac, when the R15 tests run 20 times in a row (`--repeat-each=20`), then every run passes. Given PR #11 after the fix, then CI's browser tests pass.
- **R3:** Given the database turned off and then back on, when `/` is requested, then it answers 200 with the home page. This is the existing "Thử lại loads it once the database is back" step of each R15 test.
- **R4:** Given the existing R15/R33, R31, R32 and R30 tests in `e2e/loading.spec.ts`, then they pass unchanged.
- **R5:** Given `pnpm check`, then every test, lint and the build pass, and no file under `src/` changed.

## Open questions

None. Resolved 2026-12-01 with David:

- **Issue:** [#12](https://github.com/QuocNam1998/storefront/issues/12), opened from the daviddang-nam account, which David is fine with.
- **Branch:** fixed on `feature/integrate-real-service` inside PR #11, not on `fix/12-db-down-test-flaky`.
- **What counts as fixed:** a direct check that connections are refused while the database is off, which doesn't depend on timing (R1), plus 20 repeats of the R15 tests locally and a green CI run on PR #11 (R2).
