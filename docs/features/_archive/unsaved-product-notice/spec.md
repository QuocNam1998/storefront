# unsaved-product-notice

> The `Quản lý cửa hàng` title on the admin pages opens the storefront, and Thy is asked before she leaves a product or pack with changes she hasn't saved.

## Problem

Thy edits products in admin and then wants to see them in the store, but nothing on the admin pages leads there: the `Quản lý cửa hàng` title is plain text. Once it's a link, one click can also throw away a product she forgot to save. The same already happens today, without a word, when she presses another admin link, such as `Đơn hàng`, in the middle of an edit. Asked for by David on 2027-01-01, with a screenshot of the admin header.

## Goals

- Thy gets from any admin page to the storefront in one click.
- Thy never loses typed product changes by pressing something on the page without being told first.

## Non-goals

- A notice on the category form. David asked for products.
- Saving from the notice, saving by itself, or keeping a draft. Thy goes back and presses `Lưu`.
- A link from the store back to admin (implement-admin-feature R5 still holds). Thy uses the browser's Back button or the address.
- The browser's Back and Forward buttons between two admin pages. The site can't reliably stop those.
- Opening the storefront at the product being edited. The title always opens the home page.

## Requirements

This adds to implement-admin-feature R3 (the frame around every admin page) and R7 and R10 (the product and pack forms). What they say still holds.

- **R1.** `Quản lý cửa hàng` in the header of every admin page is a link to the storefront's home page, `/`. It opens in the same tab. It looks as it does now, with an underline when pointed at. Thy stays signed in.
- **R2.** A product form or a pack form has unsaved changes when what it holds differs from what was last saved. For a new product or pack, that's from how the empty form started. A photo chosen or removed but not saved counts. Typing a value back to what was saved leaves nothing unsaved. A save that works clears it, except for anything changed while the save was on its way. A save that's refused or fails doesn't clear it.
- **R3.** With unsaved changes, pressing the title, any other link on the page, or `Đăng xuất` doesn't leave. A notice opens instead: `Bạn chưa lưu thay đổi`, `Nếu rời trang này, các thay đổi của sản phẩm sẽ mất.`, with the buttons `Ở lại` and `Rời đi`.
- **R4.** `Ở lại`, or Esc, closes the notice. Everything typed and the chosen photo are still there, and focus is back on what was pressed. `Rời đi` drops the changes and goes where Thy was going, without asking again.
- **R5.** With unsaved changes, reloading the page, closing the tab or typing another address shows the browser's own question about leaving. Its wording and language are the browser's.
- **R6.** With nothing unsaved, and on every other admin page, nothing asks. Opening a link in a new tab (Ctrl, Cmd or middle click) never asks, because the form stays open. The skip link `Bỏ qua đến nội dung chính` never asks either.
- **R7.** The title and the notice work at 412 px and 1280 px wide with no sideways scrolling, and with the keyboard alone. The notice takes focus when it opens, on `Ở lại`. The accessibility checks pass and the browser console stays clean.

## Acceptance criteria

- **R1:** Given I'm signed in on `/admin/categories`, when I press `Quản lý cửa hàng`, then the store's home page opens in the same tab. When I go back to `/admin`, then I'm still signed in.
- **R2:**
  - Given product 9's form, when I change its name and then type the old name back, then pressing the title opens the store with no notice. When I change the name, save, and press the title after `Đã lưu.`, then it's the same.
  - Given a chosen photo I haven't saved, or a pack's price changed, or a name typed on a new product, when I press the title, then the notice opens.
  - Given a changed name and a save refused for an empty slug, when I press the title, then the notice opens.
- **R3:** Given a changed product name, when I press the title, `Đơn hàng`, the link back to the product list, a pack's link or `Đăng xuất`, then the notice opens each time and I'm still on the form.
- **R4:** Given the notice opened from the title, when I press `Ở lại` or Esc, then my typing is still there and the title has focus. When I press `Rời đi`, then the store opens, nothing else asks, and the product is unchanged. Given it was opened from `Đăng xuất`, when I press `Rời đi`, then I'm signed out.
- **R5:** Given a changed product name, when I reload, then the browser asks first. Given nothing changed, then it reloads at once.
- **R6:** Given a changed product name, when I open the title in a new tab, then no notice opens and the form is as it was. Given a changed category name, when I press the title, then the store opens.
- **R7:** Given the notice at 412 px and 1280 px, then nothing scrolls sideways and the accessibility checks report no violations. Given only the keyboard, then I can open the notice, stay, open it again and leave.

## Open questions

None. Choices made from David's request, for him to confirm with this spec:

- **Which ways of leaving ask:** every link and `Đăng xuất`, not only the title, since each loses the changes the same way (R3).
- **What counts as a product:** its packs too, since prices and stock are saved there (R2). Categories don't.
