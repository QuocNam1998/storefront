# 12-db-down-test-flaky: plan

Spec: [spec.md](spec.md).

## Approach

**Root cause.** In `down` mode, `e2e/db-proxy.mjs` still listens on the database port: it accepts each new connection and destroys it straight away. What the store's database client sees depends on which arrives first, the proxy's close or the client's sign-in message:

- **The sign-in message arrived first.** The proxy closes with unread data waiting, so the operating system answers with a reset (`ECONNRESET`). postgres.js 4.1.1 treats that as a real failure and fails the page's reads at once. The page answers 500, and the test passes.
- **The close arrived first.** The client sees a clean close during sign-in (`CONNECTION_CLOSED`). postgres.js treats that as temporary: it keeps the reads waiting and tries again every 100 ms (the store's `backoff: 0.1`) until its 30 s connect timeout (`node_modules/postgres/src/pool.js:566`). The page passes 300 ms, `WhenReady` sends the skeleton with a 200 ([decision 0010](../../../decisions/0010-wait-300-ms-then-stream-page-data.md)), and the test fails on the status.

Which one happens is a race, so on a busy CI runner it goes either way (2 of 3 R15 tests failed in run 46613465579). Checked 2026-12-01 in `node:22` Linux containers, with the proxy and a script that makes the page's three catalog reads through postgres.js with the store's settings. Each round warms the pool, turns the proxy down and times the reads:

| How "down" behaves | Reads fail after (3 rounds) |
|---|---|
| Today: accept, then close | 2 ms, **527 ms**, 105 ms |
| A clean close forced every time | still waiting after 3 s in 2 of 3 rounds |
| The proxy stops listening, so connections are refused | 1–2 ms every round |

**Fix (test only):** in `down` mode the proxy stops listening, so a new connection is refused by the operating system (`ECONNREFUSED`) with no race. postgres.js treats a refusal as a real failure and fails at once, which is the "database refuses the connection" case that integrate-real-service R15 describes (R1, R2). When a test sets any other mode, the proxy listens again before answering the test's request, so the test's next step can't arrive before it's listening (R3). The existing loop that cuts open connections on `down` stays, so connections the store already holds are cut as today.

The proxy's own accept-then-destroy line for `down` can then never run, so it goes. The `ok`, `drop` and `hold` modes and the delay don't change (R4). Nothing in `src/` changes (R5), and the store's database settings (`backoff`, the connect timeout) stay as they are, because a real refused connection already fails fast.

Reused unchanged: `e2e/db-proxy.mjs`'s modes, its control port and its connection list, the `database()` and `databaseBack()` helpers in `e2e/loading.spec.ts`, and `PROXY_PORT` / `CONTROL_PORT`.

## Files

| File | Change |
|---|---|
| `e2e/loading.spec.ts` | One new test in the R15 group: with the database turned down, open 20 TCP connections to `PROXY_PORT` one after another and expect each to be refused (`ECONNREFUSED`), never connected. Then turn it back on and expect a connection that can sign in and read (`select 1` through postgres.js on the proxy's address). This doesn't depend on timing, so it fails on the current proxy every run on both macOS and Linux (R1, R3). It uses `node:net` and postgres.js directly; no helper, since only this test needs them. |
| `e2e/db-proxy.mjs` | The control handler closes the proxy's listener when the mode becomes `down`, and starts it listening again, answering only once it is, when the mode becomes anything else while it isn't listening. Remove the `down` line from the connection handler. Update the header comment's `mode=down` line only if its wording stops being true (it already says "refuse new connections and cut the open ones"). |

No new file, helper or dependency. No decision record: the choice only affects this test tool, and the reasoning is in Approach.

`docs/architecture.md` stays true ("`e2e/loading.spec.ts` makes the database slow or unreachable through a proxy"), so it doesn't change.

No CHANGELOG entry. The tests came in and get fixed within the unreleased 0.3.0 on PR #11.

## Steps

- [x] **1. Regression test.** Add the R1 test to `e2e/loading.spec.ts`. Run it alone (`pnpm exec playwright test e2e/loading.spec.ts -g "refused" --project=database --no-deps`) on the current proxy and confirm it fails because a connection was accepted while the database was down. *(R1, R3)*
- [x] **2. Fix.** Change `e2e/db-proxy.mjs` as in Approach. The step 1 test passes. Run `pnpm lint`. *(R1, R3, R4)*
- [x] **3. Repeats.** Run the R15 group 20 times on the built store (`pnpm exec playwright test e2e/loading.spec.ts -g "R15: a database that refuses" --project=database --no-deps --repeat-each=20`). Every run passes. Rerun the Linux container timing from Approach against the changed proxy: the reads fail within a few ms in every round. *(R2)*
- [x] **4. Check.** Run `pnpm check`. Confirm `git diff` touches nothing under `src/`. *(R4, R5)*
- [x] **5. CI.** Commit on `feature/integrate-real-service`, naming PR #11's failing check and issue #12, push, and confirm CI's browser tests pass on PR #11. *(R2)*

## Tests

| Req | Proved by |
|---|---|
| R1 | `loading.spec.ts` (new): 20 connections in a row to the proxy while down are all refused. |
| R2 | The three R15 tests and the error page test, 20 repeats on the built store (step 3), and CI on PR #11 (step 5). |
| R3 | `loading.spec.ts` (new): after turning the database back on, a connection signs in and reads. The existing "Thử lại loads it once the database is back" step of each R15 test. |
| R4 | The existing R15/R33, R31, R32 and R30 tests in `loading.spec.ts`, unchanged. |
| R5 | `pnpm check` passes, and `git diff --stat` shows no file under `src/`. |

## Risks

- **The listener comes back late.** If a test's next step reached the proxy before it was listening again, that connection would be refused and the page would fail. The control request answers only once the proxy is listening, and `databaseBack()` already polls until a page answers 200, so this is covered twice.
- **The port is taken while the proxy isn't listening.** Something else could take port 5434 in that moment and stop the proxy from listening again. Nothing else in the tests uses that port, and locally a leftover proxy is already checked for before a run (5434/5435). If it ever happens, the listen fails loudly and the next test fails, rather than passing by mistake.
- **Repeats on a Mac don't prove Linux.** The race was only seen on Linux. The R1 test checks the refusal directly on both, step 3 reruns the Linux timing, and step 5 is the real Linux run.
- **The store's client after a refusal.** After refused connections, postgres.js waits its 100 ms backoff before trying again. That was already the case after a reset, and `databaseBack()` waits for a 200 before the test goes on.
