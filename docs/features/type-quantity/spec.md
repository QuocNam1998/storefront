# type-quantity

> Let shoppers type any quantity the store has in stock into the quantity stepper, and show that stock on the product page.

## Problem

A shopper who wants 23 bottles of water has to press + 22 times. The number between − and + looks like a field, but it's plain text and can't be changed directly. Asked for by David on 2027-01-01, with a screenshot of the stepper reading 23. They also can't buy more than 99 of a pack however many are in stock, and the product page never says how many are left, so they can't tell what number to type.

## Goals

- A shopper can set any allowed quantity in one go, with a keyboard or on a phone.
- Stock is the only limit on a quantity. The product page always shows it, and the shopper is told when a typed number is lowered to it.

## Non-goals

- Selling more than is in stock.
- Showing the stock count on product tiles, cart lines or checkout. They keep today's notes.
- Typing quantities on the admin pages. Stock there is already a typed field.
- Changing what − and + do.

## Requirements

This adds to grocery-store R15 and R16, ui-redesign R10, R11, R13 and R19, and integrate-real-service R6. Apart from the number becoming a field, what they say still holds.

It also changes these:

- **The limit of 99 per line** ends (R11): grocery-store R18, and the same limit where ui-redesign R15, integrate-real-service R6 and 15-stepper-hover-covers-border R3 repeat it.
- **Stock text on the product page** gains the count (R10): grocery-store R10 and integrate-real-service R5 and R10. Tiles don't change.

- **R1.** The number in every quantity stepper is a field the shopper can type in: on the product page (desktop, and the bottom bar on phones), on cart lines (drawer, desktop cart panel and cart page), and on a product tile's green control. − and + still change it by one.
- **R2.** Entering the field selects the number in it, so typing replaces it. Only digits can be entered. On a phone the number keypad opens, and the page doesn't zoom in.
- **R3.** A typed number takes effect when the shopper presses Enter or leaves the field, not at each digit. On a cart line or a tile it then sets the cart's quantity, as one change. On the product page it then sets the quantity to add, and the price on the add button follows it.
- **R4.** On the product page, pressing `Thêm vào giỏ` or `Mua ngay` straight after typing adds the typed quantity, with no need to press Enter first.
- **R5.** A number above what's in stock becomes the highest quantity the shopper can still have, and they see `Đã đạt số lượng còn trong kho` by that stepper, on the product page too. On the product page, that is what's in stock less what the cart already holds. Pressing − then takes one off the lowered number, not the typed one, and the message goes away. If − is pressed straight after typing, the typed number is lowered first. If stock has fallen below what a cart line or tile already holds, − brings it down to what's in stock, and the message stays until the quantity is below that. − still stops at 1 on the product page and cart lines, and at 0 on a tile takes the product out, as today.
- **R6.** Leaving the field empty brings back the number it had, and the cart doesn't change. On the product page and on cart lines, 0 does the same, because − stops at 1 there and a line is removed with `Xoá`. On a tile, 0 takes the product out of the cart and brings back `Thêm vào giỏ`, as − does today, with focus on that button.
- **R7.** If the server refuses the change, or the store is closed, the same happens as when + is pressed: the number goes back and the message shows, or the maintenance page opens.
- **R8.** The field can be reached with the keyboard between − and +, shows the green focus ring, and has a name screen readers can read. Pressing Enter keeps focus in the field, except for a 0 on a tile (R6). Pressing Escape in the cart drawer closes it, as today, and drops a number that hasn't taken effect yet.
- **R9.** When the field isn't focused, each stepper keeps its height, colours, border and corners, and its width for numbers up to 99 (on phones the number itself may be 16 px, so R2 holds). It widens for longer numbers, so up to 5 digits can be read in full, and tiles still read `N trong giỏ` at desktop width. Nothing scrolls sideways at 390 px or 1366 px, and the accessibility checks pass.
- **R10.** The product page always shows how many of the chosen pack are in stock, at desktop and phone width, where the stock note is today: `Còn 100 trong kho`, `Sắp hết hàng · Còn 5 trong kho` at 10 or fewer, and `Hết hàng` at 0. It follows the chosen pack. The count is the store's stock, whatever the shopper's cart holds.
- **R11.** A cart line can hold any quantity up to what's in stock. There is no other limit, on any stepper, on `Thêm vào giỏ` and `Mua ngay`, or on the server.

## Acceptance criteria

- **R1:** Given an in-stock product, when I open its product page, its tile with the pack in the cart, the drawer, the cart panel and `/cart`, then each stepper's number can be typed in, and + then adds one to it.
- **R2:** Given a stepper reading 1, when I enter the field and type `23`, then it reads 23, not 123. When I type `a`, `-` or `,`, then nothing is added. The field asks phones for the number keypad.
- **R3:**
  - Given a cart line of 1 with 100 in stock, when I type `23`, then the cart count is unchanged until I press Enter, and then it's 23 after one cart change. The same happens when I press Tab instead.
  - Given a product page with the price 5.000 ₫, when I type `23` and press Enter, then the add button reads `Thêm vào giỏ · 115.000 ₫`.
- **R4:** Given an empty cart and a product page, when I type `23` and press `Thêm vào giỏ` at once, then the cart holds 23. The same goes for `Mua ngay`, which opens checkout.
- **R5:**
  - Given a pack with 5 left, when I type `20` on its cart line, its tile or its product page and press Enter, then the field reads 5 and `Đã đạt số lượng còn trong kho` shows.
  - Given 5 left and 3 in the cart, when I type `20` on the product page, then the field reads 2 and the message shows.
  - Given 5 left and a typed `20` lowered to 5 on a cart line, a tile or the product page, when I press −, then the field reads 4 and the message is gone. When I type `20` and press − without pressing Enter, then it also reads 4.
  - Given a cart line or a tile of 8 and stock that has since fallen to 5, when I press −, then it reads 5 and the message shows. When I press − again, then it reads 4 and the message is gone.
  - Given a cart line or a product page reading 1, when I press −, then it still reads 1.
- **R6:** Given a cart line of 4, when I clear the field or type `0` and press Tab, then it reads 4 and the cart is unchanged. Given a tile reading 4, when I type `0` and press Enter, then the product leaves the cart and focus is on its add button.
- **R7:** Given the server refuses cart changes, when I type `23` on a line of 1 and press Enter, then it goes back to 1 and `Không cập nhật được giỏ hàng. Vui lòng thử lại.` shows. Given a closed store, then the maintenance page opens.
- **R8:** Given only the keyboard, when I tab through a stepper, then focus goes −, field, +, with a green ring on each. When I press Enter, then focus is still in the field. Given `23` typed but not confirmed in the drawer, when I press Escape, then the drawer closes and the quantity is unchanged.
- **R9:** Given the product page, a tile, the drawer, the cart panel and `/cart` at 390 and 1366 px, then the steppers look as they did before, nothing scrolls sideways, and the accessibility checks pass. Given a quantity of 12345, then it can be read in full in each of them and nothing scrolls sideways.
- **R10:** Given a pack with 100 left, when I open its product page, then it reads `Còn 100 trong kho`. With 10 left it reads `Sắp hết hàng · Còn 10 trong kho`, and with 0 left `Hết hàng`. Given a second pack with 50 left, when I choose it, then it reads `Còn 50 trong kho`. Given 3 of 5 already in the cart, then it still reads `Còn 5 trong kho`.
- **R11:** Given a pack with 500 left, when I type `150` on its product page and press `Thêm vào giỏ`, then the cart holds 150, and still does after a reload. When I press + on that line, then it's 151. When I place the order, then it's for 151 and the stock left is 349.

## Open questions

None. Decided by David on 2027-01-01:

- **Which steppers:** all of them (R1), since they share one control.
- **When it takes effect:** on Enter or on leaving the field (R3).
- **Too high a number:** lowered to what's in stock rather than refused (R5).
- **The limit of 99:** dropped, so stock is the only limit (R11).
- **Stock on the product page:** always shown (R10).
