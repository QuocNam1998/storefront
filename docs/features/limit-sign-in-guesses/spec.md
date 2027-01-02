# limit-sign-in-guesses

> Someone guessing the admin password gets 10 wrong tries in 10 minutes, and the sign-in page tells Thy to wait when a try is refused.

## Problem

One password protects every admin page, and those pages show shoppers' names, phone numbers and addresses. Nothing slows down someone trying one password after another. David asked on 2027-01-01 for better protection that stays simple, and on 2027-01-02 for the limit to be our own code rather than a setting in Vercel.

## Goals

- Guessing the password from one internet address becomes very slow.
- Thy, blocked after too many typos, knows to wait instead of thinking the site is broken.

## Non-goals

- A second step at sign-in, such as a code from an app. It can come later as its own feature.
- Separate accounts, or a login service.
- Stopping someone who guesses from many internet addresses at once. Each address gets its own limit, so the password itself must still be long and random.
- An alert when someone is guessing.
- Telling Thy how many tries or minutes are left.
- A new message for a dropped connection while signing in. That works as it does today.

## Requirements

This replaces "Wrong-password guessing: no limit for now" in implement-admin-feature (R2). The rest of R2 still holds.

- **R1.** From one internet address, 10 wrong passwords within 10 minutes block sign-in. The 10 minutes run from the first wrong one. Until they end, every try from that address is refused, even with the right password, and trying again doesn't make the wait longer.
- **R2.** The limit holds wherever the try is sent, and when many are sent at the same moment. Sending a try to another page's address, or 50 at once, doesn't let more than 10 through.
- **R3.** The limit touches nothing else. While an address is blocked, the store, carts and checkout work from it, a browser already signed in to admin there keeps working, and sign-in works from other addresses.
- **R4.** A refused try stays on the sign-in page and says `Bạn đã nhập sai quá nhiều lần. Vui lòng thử lại sau 10 phút.` What was typed stays, and focus goes to the password field. The field isn't marked as wrong, because the password wasn't checked.
- **R5.** A wrong password under the limit says `Sai mật khẩu.` and behaves as it does now. Signing in clears the count for that address, so Thy's occasional typos never add up.
- **R6.** The message is announced by screen readers, and the page with it showing fits 412 px and 1280 px wide with no sideways scrolling and passes the accessibility checks.
- **R7.** The passwords tried are never stored. The internet addresses are, only to count, and each is deleted at the first successful sign-in from anywhere after its 10 minutes are over.

## Acceptance criteria

- **R1:** Given 10 wrong passwords from one address within 10 minutes, when I enter the right one, then it's refused and I'm not signed in. Given 10 minutes have passed since the first wrong one, when I enter the right one, then I'm signed in, even if I kept trying while blocked.
- **R2:** Given no tries yet, when 50 wrong passwords are sent at once from one address, then exactly 10 are checked and 40 are refused. Given the right password sent to `/` instead of the sign-in page, then it's refused.
- **R3:** Given a blocked address, when I add to the cart from it, then it works. Given a browser there that's already signed in, when it opens `/admin/orders`, then the orders show. Given another address, when I enter the right password, then I'm signed in.
- **R4:** Given a blocked address, when I press `Đăng nhập`, then the message shows, my typing is still there, and the field has focus and isn't marked wrong.
- **R5:** Given 9 wrong passwords, when I sign in with the right one and sign out, then I can enter 10 wrong ones again before I'm blocked.
- **R6:** Given the message at 412 px and 1280 px, then nothing scrolls sideways, and the accessibility checks report no violations.
- **R7:** Given a wrong try older than 10 minutes from one address, when someone signs in from another, then nothing about the first is left in the database.

## Open questions

None. Choices made from David's requests, to confirm with this spec:

- **"By hand" means in our own code,** instead of Vercel's Firewall.
- **The numbers:** 10 wrong passwords, 10 minutes.
