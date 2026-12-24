# implement-admin-feature

> Admin pages where Thy signs in with the shop's password to manage the catalog (categories, products and packs) and move orders from new to delivered, while shoppers see their order's status on its page. Thy can close the store for maintenance while she updates it, and reopen it when she's done.

## Problem

Since [integrate-real-service](../_archive/integrate-real-service/spec.md), the catalog, stock and orders live in the database, and Thy can change them only by editing the database directly. Several shipped features left work for "the admin pages": the real stock counts, SKUs and barcodes (integrate-real-service R3), each product's origin and storage text ([product-details](../_archive/product-details/spec.md)), and the catalog itself. Thy also has no way to see the orders shoppers place, or to keep track of which ones she has confirmed, sent out or delivered. Shoppers, for their part, can't tell what has happened to an order after placing it.

Thy runs the shop alone, from her phone at the counter and from a computer, so the admin pages need to work on both, behind a single password only she knows.

While Thy is updating the catalog, shoppers keep shopping. A sale can change a pack's stock while she has it open, and shoppers can see a half-finished change, such as a new price without its pack. For a bigger update she wants to close the store, make her changes, and open it again when everything is right.

## Goals

- Thy signs in with one password and reaches admin pages that no one else can use.
- Thy adds, edits and hides products and their packs, and enters every field the store shows plus brand, SKU and barcode.
- Thy adds, renames, reorders and removes categories and subcategories.
- Thy sees every order and moves it through `Mới` → `Đã xác nhận` → `Đang giao` → `Đã giao`, or cancels it, which puts its packs back in stock.
- Shoppers see their order's current status on its confirmation page.
- Thy closes the store for maintenance from any admin page, and it stays closed until she reopens it. While it's closed, shoppers can still browse and open their order links, but can't change their cart or place an order.

## Non-goals

- Uploading product photos or setting a product's image address. That stays its own later feature, which also picks the image host. Image addresses stay as they are.
- Editing products' and packs' attribute sets. They stay as they are, and stay hidden from shoppers (integrate-real-service R27).
- Selling by weight. Every pack the admin pages add is sold by the pack, and the admin pages don't change how a pack is sold (integrate-real-service R26).
- More than one admin, admin accounts, roles, or shopper accounts. Anyone with the password is the admin.
- Changing an order's lines, quantities, prices or shopper details, refunds, or payments. The admin pages change only an order's status.
- Telling the shopper about a status change by email, SMS or any other message. The shopper sees it only by opening their order's link.
- Deleting a product or pack for good. Removing one only hides it (R17, R19).
- Changing the store's rules (delivery fee, free-delivery threshold, delivery promise, the low-stock level), bulk import or export, reports, or a history of who changed what.
- An admin interface in any language but Vietnamese ([decision 0004](../../decisions/0004-vietnamese-only-interface.md)).
- Linking to the admin pages from the store. Thy opens them by their address.
- Closing or reopening the store by itself: on a schedule, after a time limit, when a form opens, or when a save works. Only Thy's button changes it (R37, R39).
- Changing the maintenance page's message from the admin pages.

## Changes to archived requirements

From grocery-store:

- **R22** (the delivery promise on the order confirmation): the confirmation shows `Giao hàng trong 2 giờ` only while the order is `Mới` or `Đã xác nhận` (R28).
- **R25** (what the order confirmation shows): it also shows the order's status (R27).

From integrate-real-service:

- **R12** (the confirmation link shows the same content as before): it shows that content plus the status, and the promise only as R28 allows.
- **R23** (the catalog's shape): a product can also be hidden (R17). The admin pages never put a product in a store category or add a third category level (R22).
- **R25** (a pack that isn't active isn't for sale): a hidden product counts the same as if every one of its packs were inactive (R18).

From every archived feature: each requirement about a store page other than the order confirmation holds only while the store is open. While it's closed, those pages still show, with a banner (R38), and cart changes and orders are refused with the maintenance page (R40).

## Requirements

**Signing in**

- **R1.** The admin pages live under `/admin`. Opening any of them without being signed in shows the sign-in page, and signing in there opens the page that was asked for (`/admin` for the sign-in page itself). `/admin` shows the orders list, filtered to open orders (R26).
- **R2.** The sign-in page asks only for the password. The password is kept in the site's settings on the host, never in the code or the database. With the right password, Thy is signed in on that browser for 7 days, or until she signs out. With a wrong one, the page says `Sai mật khẩu.`, empties the field and puts focus back in it. If no password is set on the host, no password signs in.
- **R3.** Every admin page has a `Đăng xuất` control. After signing out, opening any admin page shows the sign-in page again.
- **R4.** The server refuses every admin read and change from a browser that isn't signed in, even one sent straight to the server and not through the admin pages. Nothing is shown or changed.
- **R5.** Admin pages, the sign-in page included, tell search engines not to index them. Nothing in the store links to them.

**Products and packs**

- **R6.** The products list shows every product, hidden ones included, in popularity order. Each row shows the product's name, its subcategory, how many packs it has and its total stock across them. A hidden product is marked `Đã ẩn`, and a product with nothing for sale in the store is marked `Không bán`. Thy can narrow the list by category or subcategory, and by a name search that ignores accents and case, as the store's search does. Choosing a product opens its edit page.
- **R7.** Thy can add a product and edit any product. She can set its name, slug, subcategory, description, origin, storage text, brand and place in the popularity order. Name, slug and subcategory are required. The rest may be left empty, apart from the place in the order.
- **R8.** When a product is added, its slug starts as its name in lowercase without accents, with dashes in place of spaces and punctuation (`Nước suối tinh khiết` → `nuoc-suoi-tinh-khiet`). Thy can edit it then or later. A slug may hold only lowercase letters `a`–`z`, digits and single dashes between them, and no other product may have it. If a save breaks either rule, the slug field says why.
- **R9.** A product's page in the store moves to its new slug when the slug changes. Its old address shows the product not found page, and past orders aren't affected (integrate-real-service R28).
- **R10.** A product's edit page lists its packs in their order, inactive ones included and marked `Ngừng bán`. Thy can add a pack and edit any pack. She can set its label, size, unit (`g`, `ml` or `item`), the item name for unit `item` (`cuộn`), price, deal price, stock, SKU, barcode and whether it's for sale. Label, size, unit, price, stock and SKU are required.
- **R11.** A pack save is refused, and the field at fault says why, when:
  - the price isn't a whole number of đồng above 0
  - the deal price, when given, isn't a whole number of đồng above 0 and below the price
  - the stock isn't a whole number, 0 or more
  - the size isn't a number above 0
  - another pack already has the SKU.
- **R12.** Thy can change the order of a product's packs. The first pack for sale is the one tiles show and add, as today.
- **R13.** A change Thy saves to a product or pack shows in the store on the next page load: name, description, origin, storage, subcategory, order, label, unit price, price, deal (with its badge and old price), stock note and `Hết hàng` all follow (integrate-real-service R4). A price change reaches carts and checkout as integrate-real-service R29 already describes.
- **R14.** Setting a pack's stock to 0 shows it as `Hết hàng`, and setting it at or below 10 shows `Sắp hết hàng`, as the store rules already say. A stock change never changes shoppers' carts, as for a sale: a cart holding more than is now in stock keeps its quantity, and checkout names the shortfall and saves no order (integrate-real-service R7).
- **R15.** A save that works says `Đã lưu.` and leaves Thy on the same page. A save that's refused changes nothing, marks each field at fault with its reason, and moves focus to the first one. If the server can't be reached or fails, nothing changes and the page says `Không lưu được. Vui lòng thử lại.`, keeping what she typed.
- **R16.** While a save is being sent, its button reads `Đang lưu…` and can't be pressed again.
- **R17.** Thy can hide a product and show a hidden one again. Hiding asks for no confirmation and keeps all the product's details and packs.
- **R18.** A hidden product disappears from the store: tiles, search, deals, similar products, its category's lists and counts. Its own page shows the product not found page. Cart lines for it are dropped at their next load, and an order that includes it is refused as for a pack no longer for sale (integrate-real-service R25). Showing it again brings it all back, apart from the dropped cart lines.
- **R19.** Removing a pack in the admin pages means marking it not for sale (integrate-real-service R25). It stays in the product's pack list, marked `Ngừng bán`, and can be put back on sale.

**Categories**

- **R20.** The categories page lists the store categories in their order, each with its subcategories in their order and the number of products in each subcategory (hidden ones included).
- **R21.** Thy can add a store category, and add a subcategory under any store category. She can rename either, edit its slug, move a subcategory to another store category, and change the order of store categories and of the subcategories within one. Slugs follow the rules in R8, made from the name the same way, and no other category or subcategory may have the same one. A category's or subcategory's old address shows the not found page once its slug changes.
- **R22.** The catalog keeps exactly two levels: a store category has no parent, a subcategory's parent is a store category, and a product's subcategory is always a subcategory. The admin pages offer no way to break this.
- **R23.** Thy can delete a store category only when it has no subcategories, and a subcategory only when it has no products, hidden ones included. Otherwise the delete control says what has to be moved or removed first, and nothing is deleted. A delete that's allowed asks `Xóa <name>?` with `Xóa` and `Hủy` before it happens.
- **R24.** A category or subcategory Thy adds shows in the store on the next page load, with the neutral color and generic icon for a slug the store has no style for (integrate-real-service R24). Renames and new order show the same way.

**Orders**

- **R25.** Every order has a status: `Mới`, `Đã xác nhận`, `Đang giao`, `Đã giao` or `Đã hủy`. A newly placed order is `Mới`. Orders already in the database when this feature ships start as `Mới`.
- **R26.** The orders page lists orders newest first, 50 at a time, with a way to reach older ones. Each row shows the order number, the time it was placed (Vietnam time, `14/12/2026 09:05`), the shopper's name and phone, the total and the status. It starts filtered to the open orders (`Mới`, `Đã xác nhận`, `Đang giao`). Thy can filter by any one status or by all, and search by order number or phone number. The filter and search stay in the page's address. Choosing an order opens it.
- **R27.** An order's admin page shows everything the shopper entered (name, phone, email, address, note), the payment method, each line with its pack, quantity, price and line total as the order saved them, the totals, the time it was placed and the status.
- **R28.** From an order's page, Thy moves it one step forward: `Mới` → `Đã xác nhận` → `Đang giao` → `Đã giao`. She can cancel an order that is `Mới`, `Đã xác nhận` or `Đang giao`, after confirming `Hủy đơn <number>?` with `Hủy đơn` and `Không`. `Đã giao` and `Đã hủy` are final: no control changes them.
- **R29.** Cancelling an order puts each of its lines' quantities back on its pack's stock, at the same moment the status changes. A line whose pack no longer exists puts nothing back. If the order is changed in another tab first, so that it's no longer in the status the page showed, nothing changes and the page shows the order as it now is, with the message `Đơn hàng vừa được cập nhật ở nơi khác.`
- **R30.** A status change shows on the shopper's order page (R31) on its next load.

**Shopper's order page**

- **R31.** The order confirmation page (`/order/<code>`) shows the order's status label beside its order number. It shows `Giao hàng trong 2 giờ` only while the order is `Mới` or `Đã xác nhận`. Everything else on it stays as it is, including on a cancelled order.

**States and quality**

- **R32.** Admin pages load as the store's pages do (integrate-real-service R31, R32, R15): they wait up to 300 ms for their data, then show a skeleton shaped like the page, then the error page with `Thử lại` if the database can't be read within 10 s. Unknown admin addresses, and a product or order that doesn't exist, show a not found page that leads back to the admin pages.
- **R33.** An empty list says so: `Chưa có đơn hàng nào.` when there are no orders at all, `Không có đơn hàng nào phù hợp.` when a filter or search matches none, `Không có sản phẩm nào phù hợp.` for products, and `Chưa có danh mục con.` under a store category with no subcategories.
- **R34.** Every admin page works at 412 px and 1280 px wide with no sideways scrolling, and keeps every control and value from the desktop layout on a phone.
- **R35.** Every admin control can be reached and used with the keyboard, in reading order, with a visible focus ring. Reordering works without dragging. Confirmations take focus when they open, close with `Esc`, and return focus to the control that opened them. Screen readers announce `Đã lưu.`, the failure messages and the sign-in error when they appear. The automated accessibility checks pass on each admin page and on the sign-in page at both widths.
- **R36.** No admin page writes an error or warning to the browser console when the service is working.

**Maintenance mode**

- **R37.** Every admin page shows whether the store is open, with one control. While it's open, the control reads `Đóng cửa hàng để cập nhật`. While it's closed, a banner at the top says `Cửa hàng đang đóng. Khách xem được nhưng chưa đặt hàng được.` and the control reads `Mở lại cửa hàng`. Pressing it changes the store at once, with no confirmation.
- **R38.** While the store is closed, shoppers can still read everything: every store page, the cart, checkout and order links (`/order/<code>`) open as usual, with a banner at the top saying `Cửa hàng đang cập nhật, tạm thời chưa nhận đơn.` The admin pages and the sign-in page don't show it.
- **R39.** The store stays closed until Thy presses `Mở lại cửa hàng`. Saving forms, signing out, closing the browser or the site restarting don't reopen it. Once it's reopened, every store page shows as usual on its next load.
- **R40.** While the store is closed, every shopper action that writes is refused: adding to the cart (from a tile, a product page or `Mua ngay`), changing a quantity, removing a line, and placing an order. Nothing is saved, and the page is replaced with the maintenance page: the store's logo, `Cửa hàng đang cập nhật`, `Vui lòng quay lại sau ít phút.` and a `Tải lại` button that reloads the address they were on. It has no search, cart or category links. What they typed on checkout is lost. This holds for a page opened before the store closed too, and the server refuses these actions even when they're sent straight to it. Shoppers' carts on the server stay as they were. A cart the old store saved in the browser stays there and is moved only once the store is open.
- **R41.** Every admin page and form works the same whether the store is open or closed. Closing or reopening the store changes no product, pack, category, order, stock or cart.
- **R42.** Pressing the control sets the store to the state the control names. If a page opened earlier shows a stale state, and the store already is in that state, nothing changes. Either way, the page then shows the store's current state.
- **R43.** The maintenance page and the banner follow R34 to R36 at 412 px and 1280 px: no sideways scrolling, `Tải lại` reachable and usable with the keyboard with a visible focus ring, no accessibility violations and no console errors or warnings.
- **R44.** Closing the store doesn't change what search engines see. Store pages load with their usual content and status, and the maintenance page never shows when a page loads, only after a refused action (R40).

## Acceptance criteria

- **R1:** Given a browser that isn't signed in, when I open `/admin/orders`, then I see the sign-in page. When I sign in, then I'm on `/admin/orders`. Given I'm signed in, when I open `/admin`, then I see the orders list filtered to open orders.
- **R2:** Given the sign-in page, when I enter a wrong password, then it says `Sai mật khẩu.`, the field is empty and focused, and I'm not signed in. When I enter the right one, then I'm signed in, and I still am after closing and reopening the browser. Given 7 days have passed since I signed in, when I open an admin page, then I see the sign-in page. Given a host with no admin password set, when I enter any password, then I'm not signed in.
- **R3:** Given I'm signed in, when I press `Đăng xuất` and then open `/admin`, then I see the sign-in page.
- **R4:** Given a browser that isn't signed in, when it sends a product save, a status change or an orders read straight to the server, then the server refuses it and the database is unchanged.
- **R5:** Given the sign-in page and every admin page, then each tells search engines not to index it, and no store page has a link to `/admin`.
- **R6:** Given a freshly filled database, then the products list shows all 24 products in popularity order with their subcategory, pack count and total stock. When I hide `Dầu gội`, then it's marked `Đã ẩn` and still listed. When I search `nuoc suoi`, then `Nước suối tinh khiết` is listed. When I filter to `Nước uống`, then only that category's products are listed.
- **R7:** When I add a product named `Trà ô long` in `Trà` with a pack, then it shows in the store on that subcategory's page. When I try to save a product with no name, then it's refused and the name field says why.
- **R8:** When I type the name `Nước suối tinh khiết` on a new product, then the slug reads `nuoc-suoi-tinh-khiet`. When I save a slug `Nuoc Suoi!` or the slug of another product, then the save is refused and the slug field says why.
- **R9:** When I change `Nước suối tinh khiết`'s slug to `nuoc-suoi`, then `/p/nuoc-suoi` shows the product, `/p/nuoc-suoi-tinh-khiet` shows the product not found page, and an earlier order with that product still shows its line.
- **R10:** Given `Nước suối tinh khiết`'s edit page, then it lists `Chai 500 ml`, `Lốc 6 chai` and `Thùng 24 chai`. When I add a pack `Chai 1,5 lít` of 1500 ml at 9.000 ₫ with 20 in stock and SKU `NS-1500`, then it shows in the store's pack choice.
- **R11:** When I save a pack with price `0`, a deal price equal to the price, stock `-1`, size `0`, or the SKU of another pack, then each is refused and its field says why, and the pack is unchanged.
- **R12:** When I move `Lốc 6 chai` to the top of `Nước suối tinh khiết`'s packs, then its tile in the store shows and adds `Lốc 6 chai`.
- **R13:** When I set `Chai 500 ml`'s deal price to 4.000 ₫ (regular price 5.000 ₫), then the store shows 4.000 ₫ with 5.000 ₫ struck through and the product is on the deals page. When I change the description, then the product page shows the new one on its next load.
- **R14:** When I set a pack's stock to 0, then the store shows it as `Hết hàng`. When I set it to 3 while a cart holds 5 of it, then that cart still holds 5 on its next load, and placing the order saves nothing and says `chỉ còn 3`.
- **R15:** When a save works, then `Đã lưu.` shows and is announced. When the database is unreachable during a save, then the page says `Không lưu được. Vui lòng thử lại.`, my typing is still there and nothing changed.
- **R16:** Given a slow save, then its button reads `Đang lưu…` and pressing it again sends nothing.
- **R17:** When I hide a product, then no confirmation is asked. When I show it again, then its details and packs are as they were.
- **R18:** Given a cart holding `Dầu gội`, when I hide `Dầu gội`, then it's gone from tiles, search, deals, its category's lists and counts, its page shows the product not found page, and the cart drops it on its next load. Given checkout already open with it, when the shopper presses `Đặt hàng`, then no order is saved and checkout names it as no longer for sale.
- **R19:** When I mark `Thùng 24 chai` not for sale, then it's gone from the store's pack choice, and still listed on the edit page marked `Ngừng bán`. When I put it back on sale, then it returns to the store.
- **R20:** Given a freshly filled database, then the categories page lists the 3 store categories and 12 subcategories in their order, each subcategory with its product count.
- **R21:** When I add a subcategory `Cà phê` under `Nước uống`, rename it `Cà phê & ca cao`, and move it to the top of `Nước uống`, then the store shows it first in that category with the new name. When I give it a slug another category already has, then the save is refused and the slug field says why.
- **R22:** Given the product form, then its subcategory choice offers only subcategories. Given the subcategory form, then its parent choice offers only store categories, and a store category has no parent choice.
- **R23:** Given `Nước suối` with products, when I try to delete it, then nothing is deleted and I'm told to move or remove its products first. Given an empty subcategory, when I delete it and confirm `Xóa`, then it's gone from the admin pages and the store. When I press `Hủy` instead, then nothing changes.
- **R24:** When I add a store category `Đồ đông lạnh` with a subcategory, and a product in it, then the store shows the category with the neutral color and generic icon, and its pages work.
- **R25:** Given a newly placed order, then it's `Mới`. Given orders placed before this feature shipped, then each is `Mới` after it ships.
- **R26:** Given 60 orders, then the orders page shows the newest 50 and a way to reach the other 10. When I filter to `Đã giao`, reload, then search an order number, then the filter survives the reload and only that order is listed.
- **R27:** Given an order with a note and an email, then its admin page shows the shopper's name, phone, email, address, note, `Thanh toán khi nhận hàng (COD)`, each line with pack, quantity, price and line total, the totals, the time it was placed and `Mới`.
- **R28:** Given a `Mới` order, when I move it forward three times, then it reads `Đã xác nhận`, then `Đang giao`, then `Đã giao`, and no control changes it after that. Given a `Đang giao` order, when I cancel it and confirm `Hủy đơn`, then it's `Đã hủy` and final. When I press `Không` instead, then nothing changes.
- **R29:** Given an order for 2 `Chai 500 ml` with 98 left in stock, when I cancel it, then the stock reads 100. Given the same order open in two tabs, when I cancel it in one and press `Đã xác nhận` in the other, then the second tab changes nothing and shows `Đơn hàng vừa được cập nhật ở nơi khác.` with the order as `Đã hủy`.
- **R30, R31:** Given a `Mới` order, then its confirmation shows `Mới` beside the order number and `Giao hàng trong 2 giờ`. When I move it to `Đang giao` in admin and the shopper reloads, then it shows `Đang giao` and no delivery promise. When it's `Đã hủy`, then it shows `Đã hủy`, no promise, and the rest of the page as before.
- **R32:** Given a database slower than 300 ms, when I open the orders page, then a skeleton shows, then the list. Given an unreachable database, then the error page with `Thử lại` shows. When I open `/admin/products/999999` or `/admin/nonsense`, then a not found page links back to the admin pages.
- **R33:** Given no orders, then the orders page says `Chưa có đơn hàng nào.` When a search matches no order, then it says `Không có đơn hàng nào phù hợp.`; when a product search matches none, `Không có sản phẩm nào phù hợp.` Given a store category with no subcategories, then `Chưa có danh mục con.` shows under it.
- **R34:** Given every admin page at 412 px and 1280 px, then none scrolls sideways, and the phone orders list shows each order's number, time, name, phone, total and status.
- **R35:** When I sign in, filter orders, open an order, cancel it, edit a pack, reorder packs and delete an empty subcategory using only the keyboard, then each works, focus is always visible, and each confirmation takes focus, closes with `Esc` and returns focus. The accessibility checks report no violations on any admin page at either width.
- **R36:** Given the admin pages visited with the service working, then the browser console has no errors or warnings.
- **R37:** Given an open store, then every admin page shows `Đóng cửa hàng để cập nhật` and no banner. When I press it, then no confirmation is asked, the banner shows and the control reads `Mở lại cửa hàng`. Given a browser that isn't signed in, when it sends a close request straight to the server, then the store stays open (R4).
- **R38:** Given a closed store, when a shopper opens `/`, a category, `/deals`, a search, a product, the cart, checkout or their order link, then each shows as usual with the banner `Cửa hàng đang cập nhật, tạm thời chưa nhận đơn.` When I open `/admin/orders`, then it shows no shopper banner.
- **R39:** Given a closed store, when I save a product, sign out, sign in again and open `/admin`, then the store is still closed. When I press `Mở lại cửa hàng` and a shopper reloads `/`, then the banner is gone and adding to the cart works.
- **R40:** Given a closed store and a cart holding 2 `Chai 500 ml`, when a shopper adds a pack from a tile, then nothing is saved, the maintenance page shows with `Cửa hàng đang cập nhật` and `Tải lại` and no search, cart or category links, and pressing `Tải lại` brings back the page they were on with the cart still holding 2 `Chai 500 ml`. Given a shopper on a filled-in checkout opened before I closed the store, when they press `Đặt hàng`, then no order is saved, stock is unchanged and the maintenance page shows. Given a browser that sends a cart change or an order straight to the server, then it's refused and the database is unchanged.
- **R41:** Given a closed store, when I edit a pack's price, add a subcategory and move an order forward, then each works as it does with the store open. When I close and reopen the store, then products, stock, orders and carts are unchanged.
- **R42:** Given two admin tabs showing an open store, when I close the store in the first and press `Đóng cửa hàng để cập nhật` in the second, then the store stays closed and the second tab shows the banner and `Mở lại cửa hàng`.
- **R43:** Given a closed store, then the banner on a store page and the maintenance page, at 412 px and 1280 px, don't scroll sideways, `Tải lại` is reached with `Tab` and shows its focus ring, the accessibility checks report no violations, and the console has no errors or warnings.
- **R44:** Given a closed store, when `/` and a product page are loaded straight from the server, then each answers with its usual status and content, with the banner and without the maintenance page.

## Open questions

Resolved 2026-12-14 with David:

- **Scope:** products and packs, categories and orders. Photo uploads are a later feature.
- **Sign-in:** one shared password kept on the host. No accounts.
- **Devices:** phone (412 px) and desktop (1280 px) both fully supported.
- **Removing:** products and packs are only hidden, never deleted. Categories are deleted, and only when empty.
- **Order statuses:** `Mới` → `Đã xác nhận` → `Đang giao` → `Đã giao`, or `Đã hủy`, which puts stock back.
- **Shoppers** see the status on their order page, and the delivery promise only while the order is `Mới` or `Đã xác nhận`.
- **Slugs** are made from the name and stay editable; changing one breaks old links (R9, R21).
- **Fields:** everything the store shows plus brand, SKU and barcode; attribute sets aren't edited.
- **Orders list:** newest first, 50 per page, filter by status (open orders by default), search by number or phone.
- **States:** the store's loading, error and keyboard patterns.

Resolved 2026-12-23 with David:

- **Maintenance mode** is part of this feature. Thy closes the store by hand with a control on every admin page, and only that control reopens it.
- **While closed,** shoppers can read everything (store pages, cart, checkout, order links) under a banner. Every cart change and order is refused with the maintenance page, which replaces the page they were on.
- **Forms work** whether the store is open or closed. Closing it is Thy's choice.
- **Stock saved over a sale:** Thy closes the store when she wants no sale to change stock while she edits. With the store open, the last save wins.
- **Wrong-password guessing:** no limit for now (R2).
- **Signed-in length:** 7 days (R2).
- **Admin home:** `/admin` shows the orders list, filtered to open orders (R1).
- **A store left closed:** no reminder for now.
- **Search engines** keep seeing the store as usual while it's closed (R44).

Still open: none.
