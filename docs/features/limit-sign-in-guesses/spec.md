# limit-sign-in-guesses

> Someone guessing the admin password gets 10 tries in 10 minutes, and the sign-in page tells Thy what to do when a try is refused.

## Problem

One password protects every admin page, and those pages show shoppers' names, phone numbers and addresses. Nothing slows down someone trying one password after another. David asked on 2027-01-01 for better protection that stays simple.

## Goals

- Guessing the password from one internet address becomes very slow.
- Thy, blocked after too many typos, knows to wait instead of thinking the site is broken.

## Non-goals

- A second step at sign-in, such as a code from an app. It can come later as its own feature.
- Separate accounts, or a login service.
- Stopping someone who guesses from many internet addresses at once. Each address gets its own limit, so the password itself must still be long and random.
- An alert when someone is guessing. Blocked tries can be seen on Vercel's Firewall page.
- Telling Thy how many tries or minutes are left.

## Requirements

This replaces "Wrong-password guessing: no limit for now" in implement-admin-feature (R2). The rest of R2 still holds.

- **R1.** From one internet address, at most 10 sign-in tries are let through in a 10-minute window. Further tries are refused until the window ends, even with the right password. Right and wrong passwords both count as tries.
- **R2.** The limit holds wherever the try is sent. Sending it to another page's address instead of the sign-in page's doesn't get around it.
- **R3.** The limit touches nothing else. While an address is blocked, the store, carts and checkout work from it, and a browser already signed in to admin there keeps working.
- **R4.** When a sign-in try gets no answer from the site, because it was refused by the limit or the connection failed, the sign-in page stays open and says `Chưa đăng nhập được. Nếu đã thử nhiều lần, vui lòng đợi 10 phút rồi thử lại.` What was typed stays, and focus goes to the password field. The field isn't marked as wrong, because the password was never checked.
- **R5.** The next try clears or replaces that message: a wrong password says `Sai mật khẩu.` as it does now, and the right one signs in without showing any message first.
- **R6.** The message is announced by screen readers, and the page with it showing fits 412 px and 1280 px wide with no sideways scrolling and passes the accessibility checks.

## Acceptance criteria

- **R1:** Given 10 sign-in tries from one address inside one window, when I try again, then it's refused, with the right password too. Given the window has ended, when I enter the right password, then I'm signed in.
- **R2:** Given the limit is reached, when a sign-in try is sent to `/` instead of `/admin/sign-in`, then it's refused too.
- **R3:** Given the limit is reached, when I open the store from the same address and add to the cart, then it works. Given another browser there that's already signed in, when it opens `/admin/orders`, then the orders show.
- **R4:** Given the sign-in page, when a try is refused with status 429 or the connection drops, then the message shows, my typing is still there, the field has focus and isn't marked wrong, and I'm not signed in.
- **R5:** Given the message is showing, when I enter a wrong password, then it says `Sai mật khẩu.`. When I enter the right one, then the page I asked for opens and no failure message appears on the way.
- **R6:** Given the message at 412 px and 1280 px, then nothing scrolls sideways, and the accessibility checks report no violations.

## Open questions

None. Choices made from David's request, to confirm with this spec:

- **The numbers:** 10 tries in 10 minutes. Ten minutes is the longest window Vercel offers outside its Enterprise plan.
- **One message for both causes:** the page can't reliably tell a refused try from a failed connection, so the wording fits both (R4).
