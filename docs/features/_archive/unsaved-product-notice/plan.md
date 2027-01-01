# Plan: unsaved-product-notice

Spec: [spec.md](spec.md)

## Approach

**The title.** In `AdminChrome`, `Quản lý cửa hàng` becomes a `Link` to `/`. The store has its own root layout ([decision 0013](../../../decisions/0013-store-and-admin-layouts.md)), so Next.js loads the page afresh.

**The notice.** One new component, `UnsavedNotice`, which the product and pack forms render with a single prop, `unsaved`. While that's true, it does two things:

- It listens for clicks on the document before the page's own handlers see them. A plain click on a link, or on a control marked `data-leaves` (only `Đăng xuất`), is stopped, remembered, and the notice opens. New-tab clicks and `#` links pass.
- It listens for `beforeunload`, which gives the browser's own question (R5).

`Rời đi` turns both off and presses the remembered control again, so a link or `Đăng xuất` does just what it would have done. That's why no link needs changing, and why packs, the back link and any link added later are covered. The alternative, a context that `AdminChrome` and every link read, touches each link and is easy to forget on a new one.

The dialog is the existing `ui/alert-dialog`. `ConfirmButton` isn't reused: it's tied to its own button, and here any link can open the dialog.

**What's unsaved.** Each form keeps the values it last saved beside the ones it holds. A small helper in `admin-forms.ts`, `isChanged(form, saved)`, compares them field by field. `saved` is set to the values that were sent, so anything typed during a save still counts. For the photo, the product form asks whether the image shown differs from `savedImage`, which it already keeps: a new photo always has a new address, and removing a photo that was never saved isn't a change.

No new dependency, and no decision another feature would need to read.

## Files

| File | Change |
|---|---|
| `src/components/admin/AdminChrome.tsx` | The title becomes a link, and `Đăng xuất` gets `data-leaves` |
| `src/components/admin/UnsavedNotice.tsx` | New: the notice, used by both forms |
| `src/lib/admin-forms.ts` | New `isChanged`, used by both forms |
| `src/views/admin/Product.tsx`, `src/views/admin/Pack.tsx` | Keep the last saved values and render `UnsavedNotice` |
| `src/components/admin/UnsavedNotice.test.tsx` | New: the notice's rules |
| `src/lib/admin-forms.test.ts` | `isChanged` |
| `e2e/admin.ts`, `e2e/admin.spec.ts`, `e2e/admin-database.spec.ts` | Browser tests below. Those that save go in the database file |
| `docs/architecture.md` | Last step: the admin components row gains the title's link and `UnsavedNotice` |
| `CHANGELOG.md`, `package.json` | A minor version, because Thy gets something new: 0.7.0, as the open PR for type-quantity takes 0.6.0 |

## Steps

- [x] **1. The title link** in `AdminChrome`, with its browser test (R1).
- [x] **2. The notice:** `UnsavedNotice` with its tests, and `data-leaves` on `Đăng xuất` (R3, R4, R5, R6).
- [x] **3. The forms:** `isChanged` with its test, and the notice in the product and pack forms (R2).
- [x] **4. Browser tests** for R2 to R7, as listed below.
- [x] **5. Visual check** with the storefront-ui skill at 412, 768 and 1280 px: the header, and the notice over a product form (R1, R7).
- [x] **6. Docs and version,** then the full checks.

## Tests

| Req | Proved by |
|---|---|
| R1 | `admin.spec.ts`: from `/admin/categories` to `/` in the same tab, and `/admin` still signed in |
| R2 | `admin-forms.test.ts`: `isChanged`. `admin.spec.ts`: typed back, a new product, a pack's price, a chosen photo. `admin-database.spec.ts`: after a save, after a refused save, and typing during a slow save |
| R3 | `admin.spec.ts`: the title, `Đơn hàng`, the back link, a pack's link and `Đăng xuất` each open the notice |
| R4 | `UnsavedNotice.test.tsx`: `Ở lại` and Esc give focus back, `Rời đi` presses the control once. `admin.spec.ts`: leaving to the store with no second question, and signing out |
| R5 | `admin.spec.ts`: a reload asks with changes and doesn't without |
| R6 | `UnsavedNotice.test.tsx`: Ctrl, Cmd and middle clicks and `#` links pass. `admin.spec.ts`: a changed category doesn't ask |
| R7 | `admin.spec.ts`: both widths with the accessibility checks and a clean console, and the whole flow by keyboard |

## Risks

- **Back and Forward between admin pages still lose changes without asking.** Next.js has no supported way to stop them. The spec lists it as out of scope.
- **Phones may skip the browser's own question** when a tab is closed or swiped away. The site's notice still covers everything pressed on the page.
- **Shared files with the type-quantity PR** (`CHANGELOG.md`, `package.json`, `INDEX.md`, `docs/architecture.md`). Whichever merges second needs a small merge. No component overlaps.
