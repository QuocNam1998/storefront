# CLAUDE.md

Spec-driven project: every feature goes **spec → plan → implement → verify**.
Don't write code for a feature that has no approved spec and plan.

## Rules

- Read `docs/architecture.md` before any non-trivial change.
- One feature = one folder in `docs/features/<feature>/` holding `spec.md` and `plan.md`.
- Keep `docs/features/INDEX.md` current: add a row for each new feature and update its status as it moves along.
- Make a significant technical choice → record it, one file per decision, numbered `NNNN-title.md`, copied from `docs/decisions/0000-template.md`. Where it goes depends on one test: would another feature's plan need to read it?
  - Yes → `docs/decisions/` (project-wide), with a `Raised by` line naming the feature that prompted it.
  - No → `docs/features/<feature>/decisions/` (feature-only, numbered from 0001 within that feature). It is archived with the feature.
- Once a feature is verified, mark it `verified` in INDEX.md and leave its folder where it is. `/verify` then commits the feature, opens its PR into `develop`, watches CI and reports the result to David. Archive it only after its PR's CI passes: then add a last commit to that PR, `chore: archive <feature> feature`, that moves the folder to `docs/features/_archive/` and marks it `done`. David merges the PR into `develop` himself.
- Every PR into `develop`, chores and docs included, carries its own `CHANGELOG.md` entry and the matching `version` in `package.json`, so neither has to be caught up later. Bump the minor version for something new that shoppers or Thy can use, and the patch version for everything else.
- To change a feature that's `done`, write a new feature whose spec names the archived requirements it changes (e.g. "create-a-todo-list R4"). Never edit anything in `_archive/`.
- Requirement numbers (R1, R2, …) are permanent, because plans and tests refer to them. Never reuse or renumber them: add new ones after the last, and cross out a dropped one (`~~R7~~ removed: <why>`) instead of deleting it.
- Code goes in `src/`, tests in `src/**/*.test.ts(x)` beside the file under test (Vitest), browser tests in `e2e/*.spec.ts` (Playwright). Run tests with `pnpm test && pnpm test:e2e`. Every requirement in a spec should have at least one test.

## Coding rules

See [decision 0002](docs/decisions/0002-kiss-and-dry-guardrails.md).

- **KISS:** write the simplest code that meets the requirement. No abstraction, generic type, config object or option that only one caller uses or that exists "for later". Use plain functions and existing components first. Don't add a dependency for something a few lines can do.
- **DRY:** search before writing. Each thing has one source of truth: store rules (prices, shipping, roast dates) in `src/lib/store.ts`, products in the database (starting data in `db/migrations/`), the catalog's types and look in `src/data/`, look and feel in `src/index.css`. Pull logic into a shared helper when it shows up a second time. Markup that only looks similar doesn't count.
- **When KISS and DRY conflict, KISS wins.** Two small repeated lines beat the wrong abstraction.
- **Don't silence lint rules** with disable comments. `pnpm lint` limits function complexity, nesting and parameter count, and lints each TypeScript file Claude edits. When code doesn't fit, simplify it.

## Workflow commands

| Command | Use |
|---|---|
| `/spec <feature>` | Write or update `docs/features/<feature>/spec.md` |
| `/bug <issue-desc>` | Write a bug spec in `docs/features/<issue-desc>/spec.md` (e.g. `42-cart-total-wrong`, branch `fix/42-cart-total-wrong`), then use `/plan`, `/implement` and `/verify` as usual |
| `/plan <feature>` | Turn the spec into `docs/features/<feature>/plan.md` |
| `/implement <feature>` | Do the plan step by step |
| `/verify <feature>` | Check the code and tests against the spec, then open the PR, watch its CI and report the result |

## Pointers

- System overview: `docs/architecture.md`
- Why we chose X: `docs/decisions/` (project-wide), `docs/features/<feature>/decisions/` (feature-only)
- Feature status: `docs/features/INDEX.md`
- Finished work: `docs/features/_archive/`
