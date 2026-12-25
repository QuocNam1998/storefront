# integrate-real-service

> Move the catalog, stock, carts and orders from the shopper's browser and the bundled catalog file to a real database on a free tier that the store can leave later without code changes. The catalog takes the shape of categories, then products, then each product's packs as variants with their own SKU, price and stock.

## Problem

The store is deployed to Vercel, but everything a shopper creates stays on their own device: the cart and placed orders are kept in the browser, and the catalog (categories, products, prices, stock) is a file built into the site. So a placed order never reaches Thy, it disappears when the shopper clears their browser, and its confirmation link only works in the browser that placed it. Stock never changes, so the store can sell something it has run out of, and changing a price or a stock level means a new deploy.

Thy needs one place on a server that holds the catalog, stock, carts and orders, before the planned admin pages and shopper accounts can be built. She wants to start on free services and be able to move to another host later without rewriting the store. The catalog's shape has to fit what a grocery sells and what later features will add: nested categories, brands, barcodes, product details such as origin, and packs sold by weight.

## Goals

- Categories, products, packs, prices, stock, carts and orders live in a database on the server, not in the browser or in the site's code.
- The catalog has one shape that later features build on: categories with subcategories, products in a subcategory, and each product's packs as variants, each with its own SKU, price and stock.
- Stock is a real count for each pack that drops as orders are placed, and the store never sells more than it has.
- A placed order can be opened from any device by its link, and no one can find someone else's order by guessing.
- It costs nothing to run at demo traffic, and moving to another host means changing a setting, not code.
- Shoppers see the same store as before, except for the changes listed below.

## Non-goals

- Shopper accounts and sign-in. They come in a later feature; until then a cart belongs to a browser (R8).
- Admin pages or any page where Thy reads orders or edits the catalog. Until they exist, she makes changes directly in the database.
- Notifying Thy about new orders (email, Zalo or anything else).
- Real payment. Payment is still cash on delivery only, and the store is still a demo.
- Moving category colors and subcategory icons to the database. They stay part of the store's look, matched to each category (R24).
- Category trees deeper than two levels. The store shows categories and subcategories, as today.
- Selling by weight. The catalog can mark a pack as sold by weight, but this feature sells only by the pack (R26). Selling by weight is its own feature.
- Showing brand, SKU, barcode or product and pack attributes to shoppers (R27). The product-details feature may later read origin from the attributes.
- Prices in other currencies. Prices stay in whole đồng (decision 0003).
- Uploading or hosting product images. No product has a photo yet: all 24 show the category-colored placeholder. The admin feature will add uploads, keeping the image files in object storage, never in the database. This feature only gets the database ready for that (R20).
- Keeping the site working while the database is down (cached catalogs, queued cart changes). A failure shows a clear message instead (R15–R17).
- A page speed limit. A slow first load after the database has been idle is fine for the demo. A skeleton shows while the shopper waits (R31), and a page gives up after 10 seconds (R32).
- Thy's real stock counts, SKUs and barcodes. The store opens with placeholders (R3), and the admin feature lets Thy enter the real ones.
- Keeping and deleting shoppers' personal data, and Vietnam's personal data rules. Orders now keep shoppers' names, phone numbers and addresses on a third-party host with no way to delete them, which is acceptable for a demo with test data. A later feature must cover this before real shoppers use the store.
- Carrying over orders already saved in shoppers' browsers. They were demo orders and are dropped (R13).
- Holding stock for items sitting in a cart. Stock drops only when an order is placed.

## Changes to archived requirements

From grocery-store:

- **Non-goal "Stock that changes as orders are placed"**: now a goal (R4–R7).
- **Goal "orders kept in the browser"**: replaced by R10–R13.
- **R6** (the store starts with the 24 products in the appendix): the same 24 products and their packs now start in the database (R3), not in the site's code.
- **R10** (stock states): stock now belongs to each pack, not the product (R5). A product page shows the chosen pack's state, and a tile shows the state of its first pack, the one its `Thêm` button adds. The wording `Sắp hết hàng` and `Hết hàng` is unchanged, and an out-of-stock pack can't be added from anywhere.
- **R18** (at most 99 per line): still holds, and a line can also never hold more of a pack than that pack has in stock (R6).
- **R19** (the cart survives a reload): the cart now survives because the server keeps it (R8). Items no longer in the catalog, or no longer for sale (R25), are still dropped. A cart saved in the browser before this feature is moved to the server once (R9) instead of read from the browser on every visit.
- **R24** (demo notice): checkout still says this is a demo store, but no longer says the order is only saved in this browser (R14).
- **R25** (the order confirmation page): an order that isn't found keeps its heading, but its sentence no longer says orders are saved only in the browser that placed them (R30).
- **R25** (placing an order): the order is saved on the server instead of in the browser (R10), and its confirmation link opens on any device (R12). The order number shown is still `THY-` followed by 6 digits.

From nextjs-migration:

- **R4** (cart and orders stay in the browser under `thy-store.cart` and `thy-store.orders`): replaced by R9 and R13.
- **R6** (the not found page for an unknown product arrives from the server, readable with JavaScript turned off): product pages are no longer built ahead of time, because a product added in the database must get its own page (R4). An unknown product's not found page is now drawn in the browser once the page loads, like an unknown category's, and still answers 404. With JavaScript off it's blank. An unknown address still gets the not found page from the server.
- **R7** (cart parts fill in only once loaded, never showing something that may be wrong): still holds. The cart may now fill in earlier, since the server knows it, but it still never shows a wrong count or a false `Giỏ hàng đang trống.`. While it loads, the cart parts show a skeleton instead of staying empty (R31).
- **R13** (the not found page answers 404, but `/order/THY-123456` answers 200): an order link with an unknown or altered code now answers 404 too, when the page answers within 300 ms (R30). A not found page that shows after the skeleton answers 200 (R31).

From ui-redesign:

- **R21** (the footer keeps its content): its demo note no longer says orders are saved in this browser (R34).

## Requirements

**The service**

- **R1.** Categories, subcategories, products, packs, prices, deal prices, descriptions, image addresses, stock counts, carts and orders are stored in a Postgres database run by a free-tier host. Running the store at demo traffic costs nothing.
- **R2.** The store uses only standard Postgres features, so it can run against any Postgres database. Moving to another host means changing the connection setting, with no code change. Local development, unit tests, browser tests and CI each run against their own Postgres database, never the production one.
- **R3.** When this feature ships, the database holds exactly today's catalog: the 3 categories and 12 subcategories, the 24 products and their 32 packs, with the same names, slugs, descriptions, pack labels, prices, deal prices, images and order. Every brand, barcode and image is empty, every attribute set is empty, and every pack is sold by the pack and is active. Until the admin feature lets Thy enter real ones, SKUs and stock counts are placeholders. Each pack's SKU is made from its product and pack slugs (`nuoc-suoi-tinh-khiet-chai-500ml`). Every pack starts with 100 in stock, except `Hộp 330 ml` of `Nước dừa đóng hộp` with 5 and `Chai 650 ml` of `Dầu gội` with 0, so every stock note looks as it does today. Every page shows the same categories, products and text as before, apart from the changes in this spec. After that, the site's code no longer holds category names or product data.

**Catalog and stock**

- **R4.** Every page reads categories, products, prices and stock from the database each time it loads. A change made in the database (a new price, a new description, a renamed category, a stock count) shows on the next page load, with no new deploy. This includes the header, search, the category pages, deals, the home page, product pages and similar products. A product or category added in the database shows in those lists and gets its own page by its slug, like the ones there today.
- **R5.** Each pack has its own stock count, in packs: `Chai 500 ml`, `Lốc 6 chai` and `Thùng 24 chai` of `Nước suối tinh khiết` are counted separately, and selling one `Thùng 24 chai` leaves the `Chai 500 ml` count unchanged. A pack with 0 left is `Hết hàng`. A pack with 1 to 10 left is `Sắp hết hàng`. The threshold of 10 is one store-wide rule kept with the other store rules. A product page shows the state of the chosen pack. A tile shows the state of its first pack.
- **R6.** A cart line never holds more of a pack than that pack has in stock, and never more than 99. When adding one more would go over stock, the `Thêm` button, the + button (on tiles, product pages, the cart drawer, the cart panel and the cart page) and `Mua ngay` are disabled for that pack, and the shopper sees `Đã đạt số lượng còn trong kho`. The product page's quantity choice can't go above what is left of the chosen pack after what the cart already holds.
- **R7.** Placing an order takes each line's quantity off its pack's stock at the same moment the order is saved. If any line asks for more than is in stock at that moment, no order is saved, no stock changes, and checkout names each line that is short and how many are left (for example `Nước suối tinh khiết – Thùng 24 chai: chỉ còn 2`). Stock never goes below 0, even when two shoppers order the last packs at the same time.

**Cart**

- **R8.** The cart is kept on the server. Each browser gets a random shopper id the first time it changes its cart (or has an old cart moved, R9), kept in a cookie, and its cart is stored under that id. *(Changed 2026-11-30: not on its first visit, because giving a browser its id makes the server draw the page again, which broke the not found page's head and cost an extra render on every first visit.)* Reloading, closing the browser or coming back days later shows the same cart. A different browser or device, or a browser with cleared cookies, starts with an empty cart. Items no longer in the catalog are dropped from the cart, as before.
- **R9.** If a browser still has a cart saved by the previous version of the store, that cart is moved to the server the first time the browser visits, then removed from the browser. Lines for products or packs no longer in the catalog or no longer for sale are dropped, and quantities are cut down to what R6 allows. This happens once: after it, the browser stores no cart.

**Orders**

- **R10.** Placing a valid order saves it on the server, with the shopper's details, the lines, the totals and the time it was placed. The server works out every price, the subtotal, the delivery fee and the total from its own catalog and store rules, so a shopper can't change what they pay by altering the request. After the order is saved, the cart is empty.
- **R11.** Every order gets an order number of `THY-` followed by 6 digits, which no other order has.
- **R12.** The confirmation link contains a random code long enough that it can't be guessed. The order number isn't in the link. Opening the link on any device or browser shows the order, with the same content as before (grocery-store R25). A link with an unknown or altered code says the order wasn't found (R30).
- **R13.** Orders saved in a browser by the previous version are deleted from that browser on its first visit and are never sent to the server. Their old `/order/THY-…` links say the order wasn't found. After that first visit, the store keeps no cart and no orders in the browser.
- **R14.** Checkout still says this is a demo store and that no order will be delivered: `Đây là cửa hàng demo: không có thanh toán thật và đơn hàng sẽ không được giao.` It no longer says the order is only saved in this browser.

**When the service fails**

- **R15.** If a page can't load its data from the database, the shopper sees a Vietnamese error page: `Không tải được trang. Vui lòng thử lại.` with a `Thử lại` button that loads the page again. The site header and footer still show. When the failure is known within 300 ms of the request (for example, the database refuses the connection), the page answers with a server error status, not 200 and not 404. When it's known only after the skeleton has been sent (R31, R32), the same error page shows, but the status is 200, because a page's status is sent before its content and can't change after that ([decision 0010](../../../decisions/0010-wait-300-ms-then-stream-page-data.md)).
- **R16.** Changes to the cart (add, +, −, remove) show at once. If the server can't save a change, the cart goes back to what it was and the shopper sees `Không cập nhật được giỏ hàng. Vui lòng thử lại.` The message doesn't cover the phone cart bar or the product page's bottom bar, and goes away on its own.
- **R17.** While an order is being placed, the `Đặt hàng` button reads `Đang đặt hàng…` and can't be pressed again, so the order is never placed twice. If placing fails for any reason other than stock, a pack no longer for sale or a changed price (R7, R25, R29), the form keeps everything the shopper typed, the cart keeps its lines, and checkout shows `Chưa đặt được đơn hàng. Vui lòng thử lại.`

**Quality**

- **R18.** Every new message and the error page work at phone width (390 px) and desktop width (1366 px) without horizontal scrolling. Screen readers announce the messages in R6, R7, R16, R17, R25 and R29 when they appear. Showing a message never moves keyboard focus away from the control the shopper was using, except that after a stock, no-longer-sold or price problem at checkout (R7, R25, R29) focus moves to the first message, like a form error. The `Thử lại` button can be reached and pressed with the keyboard and shows the focus ring.
- **R19.** No page writes an error or warning to the browser console when the service is working (nextjs-migration R8 still holds). The existing browser and accessibility tests still pass, with their checks unchanged except where this spec changes a requirement.

**Product images**

- **R20.** Each product's image is stored in the database as a full web address, or left empty. The store shows the image from the address the database holds, as long as its host is trusted (R21), and shows the category-colored placeholder when it's empty, as today. When the admin feature later saves an uploaded photo's address on a trusted host, every page shows it with no code change and no change to the stored data.
- **R21.** The store shows product images only from trusted hosts: the site itself and the hosts on one trusted list, kept in one place. A product whose image address is on any other host shows the placeholder, and the browser never requests that address. Adding a host, such as the image storage the admin feature picks, means adding it to that list and nothing else.
- **R22.** If a product's image fails to load (the address is broken, or its host is down or answers with an error), the product shows the category-colored placeholder in its place, the same size, with no broken-image icon. This applies everywhere a product image appears: product tiles (including similar products), the product page, and cart lines in the cart drawer, the cart panel and the cart page. The browser's own report of the failed image request doesn't count against R19.

**Catalog shape**

- **R23.** The catalog is made of categories, products and packs (variants):
  - A category has a name, a slug and its place in the order, and may have a parent category. A category with no parent is a store category (`Nước uống`). A category whose parent is a store category is a subcategory (`Nước suối`).
  - A product belongs to exactly one subcategory and has a name, a slug, a description, an optional brand, an optional image (R20), a set of attributes (for example organic, or origin `Đà Lạt`) and its place in the popularity order.
  - A pack belongs to exactly one product and has a SKU that no other pack has, an optional barcode, how it's sold (by the pack or by weight), its size and unit (`500` `ml`), its label (`Chai 500 ml`), its price in whole đồng, an optional deal price, its stock count (R5), a set of attributes, whether it's active, and its place in the product's pack order. The first pack is the one tiles show and add.

  The database refuses a second pack with the same SKU, a product without a subcategory and a pack without a product.
- **R24.** Category and subcategory names, slugs and order come from the database (R4). Each category's color and each subcategory's icon stay in the site's code, matched by slug. A category or subcategory in the database with no matching style shows a neutral color and a generic icon, and its pages and its products' placeholders work like any other.
- **R25.** A pack that isn't active isn't for sale. It doesn't show in the store: not on tiles, the product page's pack choice, search, deals or similar products. Price sorting and unit prices ignore it. It's dropped from carts on their next load. If a cart still holds it at checkout, no order is saved, no stock changes, and checkout names the line with `Nước suối tinh khiết – Thùng 24 chai: không còn bán`, like a stock problem (R7). A product with no pack for sale doesn't show anywhere in the store, and its product page says the product wasn't found, like an unknown link. A category or subcategory with no product for sale stays in the store and shows its empty state.
- **R26.** In this feature, a pack sold by weight is treated as not for sale, the same as an inactive pack (R25).
- **R27.** Brand, SKU, barcode and product and pack attributes aren't shown to shoppers anywhere. Setting or changing them changes nothing on any page.
- **R28.** A saved order keeps each line's product name, pack label and price as they were when it was placed. Later catalog changes (a new price, a renamed product, an inactive pack) don't change what an existing order's confirmation shows.

**Checkout and order pages**

- **R29.** When the shopper presses `Đặt hàng`, if any line's price differs from the price checkout showed (higher or lower, including a deal that started or ended), no order is saved and no stock changes. Checkout updates its lines and totals to the new prices and names each changed line with its new and old price, for example `Nước suối tinh khiết – Chai 500 ml: giá mới 6.000 ₫ (trước đây 5.000 ₫)`, like a stock problem (R7). Pressing `Đặt hàng` again places the order at the new prices. If there are stock or no-longer-sold problems at the same time, checkout shows all of them together.
- **R30.** An order link with an unknown or altered code, including old `/order/THY-…` links (R13), shows the heading `Không tìm thấy đơn hàng`, as today, and the sentence `Đường dẫn này không khớp với đơn hàng nào. Hãy kiểm tra lại đường dẫn.` It answers with a 404 status when the page answers within 300 ms, and with 200 when the not found page shows after the skeleton (R31). A link to a real order answers 200. The browser's own report of that 404 doesn't count against R19.

**Loading**

- **R31.** A page waits up to 300 ms for its data before anything shows. If the data arrives in that time, the header, footer and content show together. If it hasn't, the header and footer show with a skeleton in the content area: plain placeholder blocks shaped like that page's own layout at phone and desktop widths. That means tiles on the home, category, deals and search pages, the image, name, price and pack choice on the product page, lines and totals on the cart and checkout pages, and the confirmation's sections on the order page. While the cart loads, the cart count, the cart drawer, the desktop cart panel and the phone cart bar show a skeleton the same way, and never a wrong count or a false `Giỏ hàng đang trống.` (nextjs-migration R7). A load that finishes within 300 ms never shows a skeleton. This applies to opening a page directly and to moving between pages. When moving between pages, the header stays on screen the whole time. When the data arrives, the content replaces the skeleton, and the header and footer don't move. Screen readers hear `Đang tải…` once and the page is marked busy. Tab never stops on a skeleton block. Under reduced motion the skeleton doesn't animate.
- **R32.** If a page's data hasn't arrived after 10 seconds, the page stops waiting and shows the error page in R15, in place of the skeleton. The status is 200, since the skeleton was sent long before (R15).
- **R33.** The error page (R15) and every not found page (unknown address, product, category or order) tell search engines not to index them, whatever their status.
- **R34.** The footer's demo note says this is a demo store, that orders won't be delivered and that there's no real payment: `Đây là cửa hàng demo. Đơn hàng sẽ không được giao và không có thanh toán thật.` No page says orders or the cart are saved in this browser.

## Acceptance criteria

- **R1:** Given the production deployment, then the catalog, carts and orders are read from and written to the free-tier Postgres database, and the host's billing page shows no charge for the month.
- **R2:** Given the store's code, when the connection setting points at a fresh local Postgres database that has been set up and filled, then every unit and browser test passes with no code change. Given a CI run or a browser test run, then the production database receives no reads or writes.
- **R3:** Given a freshly filled database, then it holds 3 categories, 12 subcategories, 24 products and 32 packs, every pack active, sold by the pack and with a different SKU (`Chai 500 ml` of `Nước suối tinh khiết` has `nuoc-suoi-tinh-khiet-chai-500ml`), and every brand, barcode, image and attribute set empty. Every pack has 100 in stock, except `Hộp 330 ml` of `Nước dừa đóng hộp` with 5 (`Sắp hết hàng`) and `Chai 650 ml` of `Dầu gội` with 0 (`Hết hàng`). When every page in the browser tests' page list is visited, then its categories, products, names, prices, packs, descriptions, images and order match the store before this feature. Given the site's source code, then it contains no category names and no product names, prices or descriptions.
- **R4:** Given `Nước suối tinh khiết` priced at 5.000 ₫ for `Chai 500 ml`, when its price is set to 6.000 ₫ in the database and the product page is reloaded, then it shows `6.000 ₫ / Chai 500 ml`, and a search for `nuoc suoi` shows the new price too. When the stock of its `Chai 500 ml` is set to 0 and the home page is reloaded, then its tile shows `Hết hàng` and its add button is disabled. When `Nước uống` is renamed in the database and any page is reloaded, then the header and the category page show the new name. When a 25th product with one pack is added to `Nước suối` in the database, then it shows on the `Nước uống` page and in search, and `/p/<its slug>` shows its product page.
- **R5:** Given `Chai 500 ml` of `Nước suối tinh khiết` with 11 left, then its tile shows no stock note. With 10 left, it shows `Sắp hết hàng`. With 0 left, it shows `Hết hàng` and can't be added. Given `Chai 500 ml` at 0 and `Thùng 24 chai` at 50, when I open the product page and choose `Thùng 24 chai`, then it shows no stock note and can be added. When an order for one `Thùng 24 chai` is placed, then `Thùng 24 chai` has 49 left and `Chai 500 ml` still has 0.
- **R6:**
  - Given `Chai 500 ml` with 5 left and an empty cart, when I add it and press + four times, then the line holds 5, its + is disabled and `Đã đạt số lượng còn trong kho` shows. `Lốc 6 chai` of the same product, with its own stock, can still be added.
  - Given `Chai 500 ml` with 5 left and 3 already in the cart, when I open its product page, then the quantity choice goes no higher than 2.
  - Given a pack with 500 left, when a line reaches 99, then its + is disabled, as before.
- **R7:**
  - Given `Lốc 6 chai` with 30 left, when I place an order for one, then the order is saved and 29 are left.
  - Given `Thùng 24 chai` with 2 left and a cart holding 3 (added before the stock dropped), when I place the order, then no order is saved, the stock stays at 2, the cart is unchanged, and checkout shows `Nước suối tinh khiết – Thùng 24 chai: chỉ còn 2` with focus on that message.
  - Given `Lốc 6 chai` with 1 left, when two shoppers each place an order for one at the same moment, then exactly one order is saved and 0 are left.
- **R8:** Given a browser that adds one product to the cart, when it closes and reopens the store, then the cart holds that product. When another browser opens the store, then its cart is empty. Given a cart holding a product that is then removed from the database, when the cart page loads, then that line is gone.
- **R9:** Given a browser with `thy-store.cart` holding 3 × `Chai 500 ml` of `Nước suối tinh khiết` and 1 line for a product not in the catalog, when it opens the new store, then the server cart holds only the 3 × `Chai 500 ml` line, `thy-store.cart` is no longer in the browser, and reloading doesn't add the line again. Given the same saved cart but only 2 `Chai 500 ml` in stock, then the moved line holds 2.
- **R10:** Given a valid checkout, when the order is placed, then the database holds the order with its details, lines, totals and time, and the cart is empty. When an order request is sent with a line price of 1 ₫, then the saved order uses the catalog price, not 1 ₫.
- **R11:** Given an order, then its number is `THY-` followed by 6 digits. Given 1,000 orders placed in a test, then no two share a number.
- **R12:** Given an order placed in one browser, when its confirmation link is opened in a second browser with no cookies, then it shows the order with the shopper's name, phone, address, lines and totals. Given that link with one character of its code changed, then the page says the order wasn't found. Given the confirmation link, then it doesn't contain the `THY-` number.
- **R13:** Given a browser with `thy-store.orders` holding order `THY-123456`, when it opens the new store, then `thy-store.orders` is no longer in the browser, the database holds no `THY-123456`, and `/order/THY-123456` says the order wasn't found. Given any page after that visit, then the browser's storage holds neither `thy-store.cart` nor `thy-store.orders`.
- **R14:** Given checkout, then it shows `Đây là cửa hàng demo: không có thanh toán thật và đơn hàng sẽ không được giao.`, and doesn't say `trình duyệt này` (this browser).
- **R15:** Given the database can't be reached, when I open the home page, a category page or a product page, then the page shows `Không tải được trang. Vui lòng thử lại.`, the header and footer, and a `Thử lại` button, and the status is 5xx. When the database is back and I press `Thử lại`, then the page loads normally. Given the database answers after 2 seconds and then drops the connection, when I open the home page, then the skeleton shows, then the same error page with the header, footer and `Thử lại` replaces it, and the status is 200.
- **R16:** Given the server refuses cart changes, when I press `Thêm` on a tile, then the tile briefly shows the quantity control, then goes back to `Thêm`, the cart count is unchanged, and `Không cập nhật được giỏ hàng. Vui lòng thử lại.` shows. At 390 px with items in the cart, then the message doesn't cover the cart bar.
- **R17:** Given a valid checkout and a server that answers slowly, when I press `Đặt hàng`, then the button reads `Đang đặt hàng…` and pressing it again places no second order. Given a server that fails the order, then the form still holds every value I typed, the cart still holds its lines, and checkout shows `Chưa đặt được đơn hàng. Vui lòng thử lại.`
- **R18:** Given each message in R6, R7, R16, R17, R25 and R29, the error page in R15 and the skeletons in R31, at 390 px and 1366 px, then the page has no horizontal scroll, the message is in a region screen readers announce, and the axe check passes. Given the R16 message appearing after pressing `Thêm` with the keyboard, then focus is still on that control. Given the error page, when I Tab to `Thử lại`, then it shows the focus ring and Enter reloads the page.
- **R19:** Given each page in the browser tests' page list, with an empty cart and with a cart and an order, then the console has no errors or warnings. Given the browser and unit tests from before this feature, then they pass, with only the checks for the requirements changed above updated.
- **R20:** Given a freshly filled database, then every product's image is empty and every page shows the placeholders, as before. When `Nước suối tinh khiết`'s image is set in the database to the full address of a photo on a host in the trusted list and the product page is reloaded, then the page, its tile on the home page and its cart line show that photo, with no code change or deploy. When the image is emptied again, then the placeholder is back.
- **R21:** Given `Nước suối tinh khiết`'s image set to an `https` address on a host not in the trusted list, when its product page and the home page load, then both show the placeholder and the browser makes no request to that host. When that host is added to the trusted list, then the same pages show the photo, with no other code change.
- **R22:** Given `Nước suối tinh khiết`'s image set to an address on a trusted host that answers 404, when the home page, its product page, and the cart drawer and cart page with it in the cart load, then each shows the category-colored placeholder at the image's usual size, and no broken-image icon. The same happens when the host can't be reached. Apart from the browser's report of the failed image request, the console has no errors or warnings.
- **R23:** Given the database, when a pack is added with a SKU another pack already has, or a product with no subcategory, or a pack with no product, then the database refuses it. Given `Nước suối tinh khiết`, then its packs come in the order `Chai 500 ml`, `Lốc 6 chai`, `Thùng 24 chai`, and its tile shows and adds `Chai 500 ml`.
- **R24:** Given a new subcategory added in the database under `Nước uống`, with a slug the site's code has no style for, and a product in it, when the `Nước uống` page loads, then the subcategory shows, and its product's tile shows a placeholder in the drinks color with the generic icon, and the page has no console errors. Given `Nước suối`, then it keeps its droplet icon and the drinks color. Given a new category with a slug the site's code has no style for, a subcategory and a product in it, when its page loads, then the product's placeholder has the neutral color and the generic icon. *(Changed 2026-11-30: the color belongs to the category, so a new subcategory under a known category keeps that category's color.)*
- **R25:**
  - Given `Thùng 24 chai` of `Nước suối tinh khiết` set to inactive, when its product page loads, then the pack choice offers only `Chai 500 ml` and `Lốc 6 chai`. When the deals page loads, then `Nước suối tinh khiết` isn't listed because of that pack's deal.
  - Given a cart holding `Thùng 24 chai` and that pack then set to inactive, when the cart page loads, then that line is gone. Given the same cart with checkout already open, when I place the order, then no order is saved and checkout shows `Nước suối tinh khiết – Thùng 24 chai: không còn bán` with focus on that message.
  - Given every pack of `Nước suối tinh khiết` set to inactive, then it shows on no tile, in no search and on no category page, and its product page says the product wasn't found.
- **R26:** Given `Lốc 6 chai` of `Nước suối tinh khiết` set to be sold by weight, when its product page loads, then the pack choice doesn't offer `Lốc 6 chai`, and it can't be added or ordered.
- **R27:** Given `Nước suối tinh khiết` with a brand, a barcode and attributes `{"origin": "Đà Lạt"}` set, when its product page, its tile and the cart load, then none of them shows the brand, SKU, barcode or attributes, and the page looks the same as before they were set.
- **R28:** Given an order with one `Chai 500 ml` of `Nước suối tinh khiết` at 5.000 ₫, when the price is changed to 6.000 ₫, the product renamed and the pack set to inactive, and the confirmation link is opened again, then it still shows `Nước suối tinh khiết`, `Chai 500 ml` and 5.000 ₫.
- **R29:**
  - Given checkout open with one `Chai 500 ml` of `Nước suối tinh khiết` at 5.000 ₫, when its price is set to 6.000 ₫ in the database and I press `Đặt hàng`, then no order is saved, the stock is unchanged, the line and totals show 6.000 ₫, and checkout shows `Nước suối tinh khiết – Chai 500 ml: giá mới 6.000 ₫ (trước đây 5.000 ₫)` with focus on that message. When I press `Đặt hàng` again, then the order is saved at 6.000 ₫.
  - Given the same checkout, when the price is lowered to 4.000 ₫ instead, then the same happens with `giá mới 4.000 ₫ (trước đây 5.000 ₫)`.
  - Given checkout open with `Thùng 24 chai` on its deal at 99.000 ₫, when the deal ends in the database and I press `Đặt hàng`, then no order is saved and checkout names the line with `giá mới 115.000 ₫ (trước đây 99.000 ₫)`.
  - Given one line whose price changed and another that is short of stock, when I press `Đặt hàng`, then checkout shows both messages.
- **R30:** Given `/order/<a random code>` or `/order/THY-123456`, when I request it, then the status is 404, the page shows `Không tìm thấy đơn hàng` and `Đường dẫn này không khớp với đơn hàng nào. Hãy kiểm tra lại đường dẫn.`, and it doesn't say `trình duyệt`. Given the database answers after 2 seconds, when I request `/order/<a random code>`, then the order skeleton shows, then the same not found content replaces it, and the status is 200. Given a real order's confirmation link, then the status is 200. Apart from the browser's report of the 404, the console has no errors or warnings.
- **R31:**
  - Given the database answers after 2 seconds, when I open the home page, then after about 300 ms the header, the footer and skeleton tiles show together, and the products replace the skeleton when they arrive without the header or footer moving. The same happens at 390 px and 1366 px, with the skeleton tiles in the same columns as the real ones, and the axe check passes while the skeleton shows.
  - Given the same slow database, when I move from the home page to `Nước uống` by its link, then the header stays and the content area shows the category skeleton until the products arrive.
  - Given the same slow database, when I open a product page, the cart page, checkout and an order's confirmation, then each shows a skeleton shaped like its own layout.
  - Given a slow cart load, then the cart count, the cart panel at 1280 px and the cart bar at 390 px show a skeleton, never `0` or `Giỏ hàng đang trống.`.
  - Given the database answers in 100 ms, when I open the home page, then no skeleton ever appears, and the header, footer and products show together.
  - Given the skeleton showing, then screen readers hear `Đang tải…` once, and Tab from the header goes past the skeleton without stopping on it. With reduced motion, then the skeleton doesn't animate.
- **R32:** Given the database never answers, when I open a product page, then the product skeleton shows, after 10 seconds the page shows `Không tải được trang. Vui lòng thử lại.` with the `Thử lại` button in its place, and the status is 200.
- **R33:** Given the database can't be reached, or answers after 2 seconds and then drops the connection, when I open the home page, then the error page tells search engines not to index it. Given an unknown address, an unknown product, an unknown category and an unknown order link, then each not found page tells search engines not to index it. Given a normal product page, then it doesn't.
- **R34:** Given any page, then the footer shows `Đây là cửa hàng demo. Đơn hàng sẽ không được giao và không có thanh toán thật.` Given every page in the browser tests' page list, with an empty cart and with a cart and an order, then no page contains `trình duyệt này`.

## Open questions

None.

**Settled (kept for `/plan`)**

- **Wording of the three texts that mentioned the browser.** David chose the wording of checkout's demo note (R14), the footer's demo note (R34) and the order-not-found sentence (R30). Thy may reword them later, which changes only those strings and the tests that check them.

- **Wording of the other new messages.** Thy confirmed `Đã đạt số lượng còn trong kho`, `chỉ còn N`, `không còn bán`, `giá mới … (trước đây …)`, `Không tải được trang. Vui lòng thử lại.`, `Không cập nhật được giỏ hàng. Vui lòng thử lại.`, `Chưa đặt được đơn hàng. Vui lòng thử lại.`, `Đang đặt hàng…` and `Đang tải…`.
- **Statuses when a page streams.** [Decision 0010](../../../decisions/0010-wait-300-ms-then-stream-page-data.md): a page waits up to 300 ms, then sends the header, footer and skeleton. A page that fails or isn't found within 300 ms answers 5xx or 404. Once the skeleton has been sent the status is 200, even for the error and not found pages (R15, R30, R31, R32). Search engines are told not to index those pages (R33). A failure after the skeleton writes a React error to the console. R19 covers a working service only, so that's accepted.

- **The catalog's shape.** David chose categories → products → packs as variants, with stock on each pack (R5), category names in the database and their look in code (R24), selling by the pack only for now (R26), and brand, SKU, barcode and attributes stored but not shown (R27). `/plan` records the table design in a project-wide decision (raised by integrate-real-service). It starts from David's `categories`, `products` and `product_variants` tables and adds what this spec needs that they don't hold yet: slugs, descriptions, image addresses, pack labels, deal prices, stock counts and display order.
- **Starting data.** Stock counts, SKUs and barcodes are filled in with the admin feature. Until then the store opens with placeholders that keep today's look (R3).
- **A tile whose first pack is sold out** shows `Hết hàng`, even when a bigger pack is still in stock (R5).
- **The host** is Neon through Vercel. `/plan` checks its free limits against the store and records the choice in a project-wide decision, because admin and accounts will build on it. The store still uses only standard Postgres, so it can move (R2).
- **A price that changes during checkout** stops the order, and checkout shows the new prices first (R29).
- **An unknown order link** answers 404 (R30).
- **An unknown product with JavaScript off** shows a blank page that answers 404, like an unknown category. David chose this on 2026-11-30 over a request filter that would look up every product address in the database first (nextjs-migration R6 above).
- **Speed.** No speed limit for the demo. A skeleton shows after 300 ms (R31), and a page gives up after 10 seconds (R32).
- **Shoppers' personal data** is a non-goal for the demo. A later feature must cover it before real shoppers use the store.
- **Project rules.** `/plan` includes updating CLAUDE.md (products no longer live in `src/data/`), the architecture (browser storage is no longer the only storage, and the data flow changes), and decision 0007's note that moving the catalog to the server is the backend feature's job.
