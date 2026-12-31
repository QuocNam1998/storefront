# Plan: admin-image-feature

Spec: [spec.md](spec.md)

## Approach

The store already shows `products.image_url` everywhere through `ProductImage`, with the trusted host list and the placeholder fallback. So this feature only has to fill that column from the product form. There's no migration, and no store page changes.

**Choosing (browser).** A new `PhotoField` in the product form shows the image with the existing `ProductImage`, so the crop, placeholder and load-failure fallback are the store's own (R1, R16). Its buttons open a hidden file input limited to JPEG, PNG and WebP. A chosen file is checked for type and size, then decoded, cropped to its center square and shrunk to at most 1000 px as a JPEG ([feature decision 0001](decisions/0001-shrink-in-browser-finish-on-server.md)). That JPEG is both the preview and what gets sent.

**Saving.** The form keeps the photo as `'keep'`, `'remove'` or the new JPEG, and passes it to the existing `saveProductForm` action as a third argument. `useSave` already gives the button text, messages, and a form that keeps its values after a failure (R6, R7). In `saveProduct`:

1. `checkProduct` runs first, so a form with an empty name uploads nothing.
2. A new photo goes through `sharp` and then to Vercel Blob ([decision 0015](../../../decisions/0015-product-photos-on-vercel-blob.md)).
3. The existing transaction writes `image_url` with the other fields.

If step 2 fails, the transaction never starts. If step 3 is refused, for example because the slug is taken, the uploaded file is unused and the product is unchanged. Saving again writes the same file.

**Sign-in and size (R9).** `requireAdmin()` already comes first in the action. A request over 1 MB is refused by Next.js's own limit, which stays at its default.

**iPhone photos.** WebKit bug reports say Safari converts HEIC to JPEG when a page accepts JPEG but not HEIC. That's not Apple documentation, so it gets checked on a real iPhone (step 6). If a HEIC file does arrive, R5's type message shows.

## Files

| File | Change |
|---|---|
| `package.json`, `pnpm-lock.yaml` | Add `@vercel/blob` (stores the photos, decision 0015) and `sharp` (decodes and compresses them on the server, feature decision 0001; Next.js already installs it) |
| `src/lib/products.ts` | `storePhoto(photo)`, not exported: makes the WebP, uploads it with a 10 s limit and returns its address. `saveProduct` takes a third argument, `photo: 'keep' \| 'remove' \| Blob = 'keep'`. `getProductForAdmin` also returns `image` |
| `src/lib/admin-forms.ts` | The `Photo` type, shared by the form and the server |
| `src/lib/admin-actions.ts` | `saveProductForm` takes `photo: unknown = 'keep'` and refuses anything that isn't one of the three |
| `src/lib/store.ts` | The Blob store's host in `TRUSTED_IMAGE_HOSTS`, once the store exists |
| `src/components/ProductImage.tsx` | `isTrusted` accepts `blob:` addresses, the browser's address for a photo chosen on that page |
| `src/components/admin/PhotoField.tsx` | New: the photo section, with its checks and the shrinking beside it. It's its own file because `Product.tsx` already holds five components, and the section has its own state |
| `src/views/admin/Product.tsx` | Takes `image`, holds the photo, shows `PhotoField` first in the form and sends the photo with the save |
| `src/app/admin/(signed-in)/products/new/page.tsx` | `image: null` for a new product |
| `e2e/photo-store.mjs` | New: the stand-in for Vercel Blob. It keeps uploads in memory, serves them back, and can be told to fail. Needed because Blob has no local version |
| `playwright.config.ts` | Starts the stand-in, and points the store under test at it with `VERCEL_BLOB_API_URL` and a made-up `BLOB_READ_WRITE_TOKEN` |
| `.env.example` | An optional, commented-out `BLOB_READ_WRITE_TOKEN` for a development store, with a warning never to use production's |
| Tests | `products.test.ts`, `admin-actions.test.ts`, `ProductImage.test.tsx`, new `PhotoField.test.tsx`, `e2e/admin.spec.ts`, `e2e/admin-database.spec.ts` |
| `docs/architecture.md` | Last step. Purpose (editing photos), Site components (product image), Admin data, Admin components, Data flow 7 and the "everything else comes from the database" line, Tech stack (Blob, sharp), Conventions (the stand-in, the development store) |

## Steps

Work on the `feature/upload-product-image` branch, off `develop`.

- [x] **1. The server saves a photo.** Dependencies, the `Photo` type, `storePhoto`, `saveProduct`, `getProductForAdmin` and `saveProductForm`, with their unit tests. The form still sends no photo, so nothing changes for Thy. (R6, R7, R8, R9, R12)
- [x] **2. The photo section.** `PhotoField`, `blob:` in `ProductImage`, and the product form sending the photo, with component tests. After a save that works, the notes go away and the photo counts as saved. (R1, R2, R3, R4, R5, R6, R7, R11, R16)
- [x] **3. The stand-in and the browser tests for saving.** `e2e/photo-store.mjs`, `playwright.config.ts`, and tests that add, replace and remove a photo and follow it through the store. (R6, R7, R8, R9, R10, R11, R12, R13)
- [x] **4. Widths, keyboard and accessibility.** Browser tests for the section at 412 and 1280 px, with and without a photo. (R14, R15)
- [x] **5. Visual check** with the `storefront-ui` skill: the form, a tile, the product page and a cart line with a real photo, at both widths. (R1, R10, R12, R14)
- [x] **6. The real photo store.** David creates the public Blob store in Vercel and connects it to Production only. Its host then goes into `TRUSTED_IMAGE_HOSTS`. After the deploy, David saves one photo from an iPhone, including a HEIC one, and checks that it shows upright in the store. (R2, R10, R11, R17)
- [x] **7. Update `docs/architecture.md`** and run `pnpm check`.

## Tests

| Requirement | Proved by |
|---|---|
| R1, R2 | `PhotoField.test.tsx`: the placeholder with `Chọn ảnh` only; a photo with `Đổi ảnh` and `Xóa ảnh`; the file input's accepted types |
| R3 | `admin-database.spec.ts`: a landscape JPEG shows its center with the note, and the store still shows the placeholder. `PhotoField.test.tsx`: an empty choice changes nothing |
| R4 | `PhotoField.test.tsx`: the note shows only when a photo was saved. `admin-database.spec.ts`: the store keeps the photo until the save |
| R5 | `admin-database.spec.ts`: a PDF, an 11 MB JPEG and a text file named `.jpg` each show their message and keep the image, then a PNG clears it |
| R6 | `admin-database.spec.ts`: a new product and its photo from one save, still there after a reload |
| R7 | `products.test.ts`: a failed upload leaves the row unchanged, and an invalid form uploads nothing. `admin-database.spec.ts`: the stand-in refuses, the message shows and the photo stays; it recovers, and saving again saves both |
| R8 | `products.test.ts`: `'keep'` leaves `image_url` alone |
| R9 | `admin-actions.test.ts`: signed out, a photo changes nothing and nothing is uploaded; signed in, a wrong value is refused. `products.test.ts`: a PDF and a cut-off JPEG are refused before the upload. `admin-database.spec.ts`: the action refuses an 11 MB request |
| R10 | `admin-database.spec.ts`: tile, similar products, product page, drawer, panel and cart page after adding, replacing and removing |
| R11 | `admin-database.spec.ts`: a JPEG with a rotation mark is upright in the preview and in the store, checked by the color of its corners. A real iPhone in step 6 |
| R12 | `products.test.ts`: a detailed 1000 px image comes out at 300 KB or less, 1000 px wide and with no metadata, from an input with a GPS location. `admin-database.spec.ts`: the same for a large photo sent through the form |
| R13 | `admin-database.spec.ts`: the photo survives hiding and showing, and closing and reopening; a photo saved while the store is closed shows |
| R14, R15 | `admin.spec.ts`: both widths and axe without a photo. `admin-database.spec.ts`: the same with one, plus choosing, replacing and removing from the keyboard, with focus checked after each. `PhotoField.test.tsx`: notes and messages are in a live region |
| R16 | `admin-database.spec.ts`: a saved address answering 404 shows the placeholder, and a new photo can be saved |
| R17 | Decision 0015's figures against Vercel's published limits. No automated test |

## Risks

- **Step 6 needs David.** Until the store exists and its host is listed, production can't save or show photos. Steps 1 to 5 don't depend on it. The feature shouldn't be merged before the host is listed.
- **Tests run in Chromium only.** Decoding, turning upright and JPEG export in Safari are checked by hand in step 6. If an iPhone sends HEIC after all, accepting it is a spec change (R5).
- **Very large photos on old phones** may fail to decode for lack of memory. Thy then sees `Không đọc được ảnh này.`, and nothing is lost.
- **The Blob client retries failed uploads.** The 10 s limit keeps Thy from waiting on it, and the stand-in's failure answers with an error the client doesn't retry, so the test stays quick.
- **`VERCEL_BLOB_API_URL` isn't in the docs we read.** It worked with `@vercel/blob` 3.0.1 in a throwaway test on 2026-12-27. Only the browser tests depend on it.
- **Focus when buttons change.** `Xóa ảnh` disappears once pressed, so focus has to move to `Chọn ảnh`. The keyboard test covers it.
- **Stale servers in browser tests.** The stand-in is one more port to check for leftovers before `pnpm check`, along with 5173, 5434 and 5435.
