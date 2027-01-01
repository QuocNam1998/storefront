# type-quantity

> Let shoppers type a quantity into the quantity stepper, instead of only pressing − and + one step at a time.

## Problem

A shopper who wants 23 bottles of water has to press + 22 times. The number between − and + looks like a field, but it's plain text and can't be changed directly. Asked for by David on 2027-01-01, with a screenshot of the stepper reading 23.

## Goals

- A shopper can set any allowed quantity in one go, with a keyboard or on a phone.
- The quantity limits stay as they are, and the shopper is told when a typed number is lowered to what's in stock.

## Non-goals

- Changing the limits: what's left in stock, and 99 per line.
- Typing quantities on the admin pages. Stock there is already a typed field.
- Changing what − and + do.

## Requirements

This adds to grocery-store R15 and R16, ui-redesign R10, R11, R13 and R19, and integrate-real-service R6. Apart from the number becoming a field, what they say still holds.

- **R1.** The number in every quantity stepper is a field the shopper can type in: on the product page (desktop, and the bottom bar on phones), on cart lines (drawer, desktop cart panel and cart page), and on a product tile's green control. − and + still change it by one.
- **R2.** Entering the field selects the number in it, so typing replaces it. Only digits can be entered. On a phone the number keypad opens, and the page doesn't zoom in.
- **R3.** A typed number takes effect when the shopper presses Enter or leaves the field, not at each digit. On a cart line or a tile it then sets the cart's quantity, as one change. On the product page it then sets the quantity to add, and the price on the add button follows it.
- **R4.** On the product page, pressing `Thêm vào giỏ` or `Mua ngay` straight after typing adds the typed quantity, with no need to press Enter first.
- **R5.** A number above the limit becomes the highest quantity allowed. When stock is the reason, the shopper sees `Đã đạt số lượng còn trong kho` by that stepper, on the product page too. When the limit of 99 is the reason, the field shows 99 with no message.
- **R6.** Leaving the field empty brings back the number it had, and the cart doesn't change. On the product page and on cart lines, 0 does the same, because − stops at 1 there and a line is removed with `Xoá`. On a tile, 0 takes the product out of the cart and brings back `Thêm vào giỏ`, as − does today, with focus on that button.
- **R7.** If the server refuses the change, or the store is closed, the same happens as when + is pressed: the number goes back and the message shows, or the maintenance page opens.
- **R8.** The field can be reached with the keyboard between − and +, shows the green focus ring, and has a name screen readers can read. Pressing Enter keeps focus in the field, except for a 0 on a tile (R6). Pressing Escape in the cart drawer closes it, as today, and drops a number that hasn't taken effect yet.
- **R9.** When the field isn't focused, each stepper keeps its size, colours, border and corners (on phones the number itself may be 16 px, so R2 holds), and tiles still read `N trong giỏ` at desktop width. Nothing scrolls sideways at 390 px or 1366 px, and the accessibility checks pass.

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
  - Given 100 or more in stock, when I type `150`, then the field reads 99 and no message shows.
- **R6:** Given a cart line of 4, when I clear the field or type `0` and press Tab, then it reads 4 and the cart is unchanged. Given a tile reading 4, when I type `0` and press Enter, then the product leaves the cart and focus is on its add button.
- **R7:** Given the server refuses cart changes, when I type `23` on a line of 1 and press Enter, then it goes back to 1 and `Không cập nhật được giỏ hàng. Vui lòng thử lại.` shows. Given a closed store, then the maintenance page opens.
- **R8:** Given only the keyboard, when I tab through a stepper, then focus goes −, field, +, with a green ring on each. When I press Enter, then focus is still in the field. Given `23` typed but not confirmed in the drawer, when I press Escape, then the drawer closes and the quantity is unchanged.
- **R9:** Given the product page, a tile, the drawer, the cart panel and `/cart` at 390 and 1366 px, then the steppers look as they did before, nothing scrolls sideways, and the accessibility checks pass.

## Open questions

None. Approved by David on 2027-01-01, for every stepper:

- **Which steppers:** all of them (R1), since they share one control.
- **When it takes effect:** on Enter or on leaving the field (R3).
- **Too high a number:** lowered to the limit rather than refused (R5).
