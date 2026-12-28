# admin-image-feature

> Thy can add, replace and remove a product's photo on its admin page, so shoppers see the real product instead of a colored placeholder and can tell whether it's what they need.

## Problem

Shoppers can't see what they're buying. Every product shows a square in its category's color with a generic icon, so two snacks or two bottles of water look the same until the shopper reads the text. They can't check the brand, the packaging or the kind of product against what they want.

The store can already show a photo for each product ([integrate-real-service](../_archive/integrate-real-service/spec.md) R20 to R22), but Thy has no way to give it one. [implement-admin-feature](../_archive/implement-admin-feature/spec.md) left photos for a later feature, which is this one. Thy runs the shop alone, from a phone at the counter and from a computer, so adding a photo has to work on both.

## Goals

- Thy adds, replaces and removes a product's photo from the product's admin page, with no help from a developer.
- Thy sees the photo as shoppers will see it before saving.
- Shoppers see the photo everywhere the store shows the product's image.

## Non-goals

- More than one photo per product, or a gallery on the product page.
- Photos for packs. All of a product's packs share its photo.
- Moving, zooming, rotating or otherwise editing a photo in the admin pages.
- Pasting the web address of a photo hosted elsewhere.
- Photos for categories, or changing category colors and icons.
- Adding photos to many products at once, or marking products without a photo in the admin product list.
- Changing where the store shows images, or their size there.
- Supplying photos for the 24 starting products. They keep the placeholder until Thy adds one.

## Changes to archived requirements

- **implement-admin-feature, non-goals:** "Uploading product photos" is now covered here. Setting an image's address by hand still isn't.
- **integrate-real-service R21:** the place where uploaded photos are kept joins the trusted list, as R21 expects. The rule itself doesn't change.

## Requirements

**Choosing a photo**

- **R1.** The product form, for a new product and an existing one, has a photo section labelled `Ảnh sản phẩm (không bắt buộc)`. It shows the product's current image as the store does: its photo cropped to a square around the center, or the category-colored placeholder.
- **R2.** With no photo, the section has a `Chọn ảnh` control. With one, it has `Đổi ảnh` and `Xóa ảnh`. `Chọn ảnh` and `Đổi ảnh` open the device's own file picker, which on a phone lets Thy use the photo library or, where the phone offers it, the camera.
- **R3.** Choosing a photo shows it in the section straight away, cropped as in R1, with the note `Ảnh mới, chưa lưu.` Nothing in the store changes yet. Closing the file picker without choosing leaves everything as it was.
- **R4.** `Xóa ảnh` shows the placeholder straight away, with no confirmation. If the product has a saved photo, the note reads `Ảnh sẽ bị xóa khi lưu.` Nothing in the store changes until the save.
- **R5.** JPEG, PNG and WebP photos of up to 10 MB are accepted. Any other file is refused as soon as it's chosen, and the section keeps the image it had. The message is `Chỉ nhận ảnh JPEG, PNG hoặc WebP.` for another type, `Ảnh lớn hơn 10 MB. Vui lòng chọn ảnh nhỏ hơn.` for a larger file, and `Không đọc được ảnh này. Vui lòng chọn ảnh khác.` for a file that can't be opened as an image. The message goes away once an accepted photo is chosen.

**Saving**

- **R6.** The photo is saved by the form's one `Lưu` control, together with the product's other fields. For a new product, one save creates the product with its photo. `Đang lưu…` and `Đã lưu.` cover the photo too, and the notes in R3 and R4 go away after a save that works.
- **R7.** A save either changes everything or nothing. If the photo can't be stored, no other field is saved either, and the page says `Không lưu được. Vui lòng thử lại.` If a save is refused or fails for any reason, the chosen photo or the removal stays in the form, so Thy can save again without choosing it again.
- **R8.** Saving without touching the photo leaves the product's image exactly as it was.
- **R9.** The server refuses a photo from a browser that isn't signed in, and checks type, size and that the file is an image (R5) itself, even when the form is bypassed. A refused photo is neither stored nor shown.

**In the store**

- **R10.** After a save, the new photo, or the placeholder after a removal, shows on the next page load everywhere the store shows the product's image: tiles (similar products included), the product page, and cart lines in the drawer, the panel and the cart page. A replaced photo never shows again on a page loaded after the save.
- **R11.** A photo taken on a phone shows the right way up, in the admin preview and in the store.
- **R12.** Photos are sent to shoppers at a size suited to a web page, whatever Thy uploaded: at most 300 KB each, and still sharp at the product page's image size. The copy shoppers receive doesn't contain the location where it was taken.
- **R13.** Hiding a product, showing it again, or closing and reopening the store keeps its photo. Photos can be changed while the store is closed.

**Quality**

- **R14.** The photo section works at 412 px and 1280 px wide with no sideways scrolling and every control present at both.
- **R15.** Every control in the section can be reached and used with the keyboard, in reading order, with a visible focus ring. After choosing or removing a photo, focus stays in the section and is never lost. Screen readers announce the notes and messages in R3, R4 and R5, and the automated accessibility checks pass at both widths.
- **R16.** If the saved photo fails to load on the admin page, the section shows the placeholder, and `Đổi ảnh` and `Xóa ảnh` still work.
- **R17.** Storing and serving photos costs nothing at demo traffic, as for the database (integrate-real-service R1).

## Acceptance criteria

- **R1, R2:** Given `Nước suối tinh khiết` with no photo, when its admin page opens, then the photo section shows the drinks placeholder and `Chọn ảnh`, and no `Xóa ảnh`. Given it has a photo, then the section shows that photo as a square, with `Đổi ảnh` and `Xóa ảnh`.
- **R3:** Given that page, when Thy chooses a landscape JPEG, then its center shows as a square with `Ảnh mới, chưa lưu.`, and the product page in another tab still shows the placeholder after a reload. When Thy opens the picker again and closes it, then the chosen photo is still there.
- **R4:** Given a product with a saved photo, when Thy presses `Xóa ảnh`, then the placeholder and `Ảnh sẽ bị xóa khi lưu.` show, and the store still shows the photo until the save.
- **R5:** Given the form, when Thy chooses a PDF, an 11 MB JPEG, or a text file renamed to `.jpg`, then the matching message shows and the image is unchanged. When Thy then chooses a valid PNG, then the message goes away and the PNG shows.
- **R6:** Given a new product with its fields filled in and a photo chosen, when Thy saves once, then the page says `Đã lưu.`, and reloading it shows the product with its photo.
- **R7:** Given a changed name and a chosen photo, when photo storage fails during the save, then the page says `Không lưu được. Vui lòng thử lại.`, the stored name and image are unchanged, and the photo is still in the form. When storage works again and Thy saves, then both are saved. Given a chosen photo and an empty name, when Thy saves, then the name's error shows and the photo is still in the form.
- **R8:** Given a product with a photo, when Thy changes only its description and saves, then the store shows the same photo.
- **R9:** Given a browser that isn't signed in, when it sends a photo straight to the server, then it's refused and nothing is stored. Given a signed-in browser that sends a PDF or an 11 MB file straight to the server, then it's refused and the product is unchanged.
- **R10:** Given `Nước suối tinh khiết` for sale and in the cart, when a photo is saved for it, then after a reload its home tile, product page, cart drawer, cart panel and cart page show the photo. When the photo is replaced, then they show the new one after a reload. When it's removed, then they show the placeholder.
- **R11:** Given a JPEG stored sideways with a rotation mark, as phones save them, when it's chosen and saved, then the preview and the product page show it upright.
- **R12:** Given an 8 MB phone photo that contains a location, when it's saved and the product page loads, then the image the browser receives is at most 300 KB, has no location in it, and is at least as many pixels wide as the image area on a 1280 px wide screen.
- **R13:** Given a product with a photo, when it's hidden and shown again, or the store is closed and reopened, then its photo is unchanged. Given a closed store, when Thy saves a new photo, then the product page shows it.
- **R14, R15:** Given the product form at 412 px and 1280 px, with and without a photo, then nothing scrolls sideways and the accessibility checks pass. When Thy uses only the keyboard to choose, replace and remove a photo, then each works, the focus ring is visible, focus stays in the section, and each note or message is announced.
- **R16:** Given a saved photo whose address answers 404, when the admin page opens, then the placeholder shows, and Thy can choose and save a new photo.
- **R17:** Given the photo storage `/plan` chooses, then its free plan covers the 24 products' photos at demo traffic, checked against the provider's published limits.

## Open questions

None. Resolved 2026-12-27 with David:

- **How many photos:** one per product.
- **Pack photos:** none. Packs share the product's photo.
- **Photos that aren't square:** cropped around the center, with the result shown before saving.
- **When a change goes live:** with the form's save, not at once.
- **File types and limit (R5):** JPEG, PNG and WebP, up to 10 MB. HEIC, the iPhone camera's own format, isn't on the list. The plan covers what an iPhone sends.
- **Size shoppers receive (R12):** at most 300 KB per photo, with the location removed.
- **Wording:** the Vietnamese labels and messages in R1 to R5, as written.
- **Where photos are stored:** [decision 0015](../../decisions/0015-product-photos-on-vercel-blob.md).
