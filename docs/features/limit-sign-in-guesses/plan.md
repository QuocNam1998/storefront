# Plan: limit-sign-in-guesses

Spec: [spec.md](spec.md)

## Approach

**The limit** is one rate-limit rule in Vercel's Firewall, set in the dashboard, with no code, table or package ([decision 0017](../../decisions/0017-sign-in-limit-in-vercel-firewall.md)). It matches the sign-in server action by name, not the page's address: Next.js runs an action sent to any page of the site, so a rule on `/admin/sign-in` could be walked around (R2).

**The message** is a small change to `SignIn`. Today a refused try makes `signIn()` reject, nothing catches it, and the error page replaces the form. The fix catches the rejection and shows the message in the line that already says `Sai mật khẩu.`. A successful sign-in also rejects, because that's how Next.js delivers the action's redirect, so the catch first hands such errors back with Next.js's `unstable_rethrow`. Without that, the failure message would flash on every good sign-in (R5).

The `wrong` flag becomes the message to show, and the field is marked wrong only for `Sai mật khẩu.`.

## The rule

In Vercel: the project → Firewall → Configure → New Rule.

| Field | Value |
|---|---|
| Name | `Limit admin sign-in` |
| If | Server Action Name equals `src/lib/admin-actions.ts#signIn` |
| Then | Rate Limit, fixed window, 600 seconds, 10 requests, by IP address |
| When over the limit | Log first, then Too Many Requests (429) |

There's no condition on the environment, so previews are covered as well.

## Files

| File | Change |
|---|---|
| `src/views/admin/SignIn.tsx` | Catch a failed try and show the message |
| `e2e/admin.spec.ts` | Browser tests below |
| `README.md` | Admin pages section: the limit, where the rule is, and a long random password |
| `docs/architecture.md` | Last step: the admin sign-in row gains the limit and the rule's place |
| `CHANGELOG.md`, `package.json` | A patch version, 0.7.1 |

## Steps

- [ ] **1. The message:** `SignIn` with its browser tests (R4, R5, R6).
- [ ] **2. Visual check** with the storefront-ui skill at 412 and 1280 px (R6).
- [ ] **3. Docs and version,** then the full checks.
- [ ] **4. David adds the rule on Log** and publishes it. One sign-in must then show up under the rule on the Firewall page. That proves the action's name is right, because a wrong name matches nothing and gives no warning.
- [ ] **5. David switches the rule to 429** once step 1 is live in production, and the checks below are run there (R1, R2, R3).

## Tests

| Req | Proved by |
|---|---|
| R1 | By hand on the live site: the 11th try inside a window is refused, and the right password works after it ends. The limit lives in Vercel, so the repository's tests can't reach it |
| R2 | By hand: with the limit reached, the same request sent to `/` is refused |
| R3 | By hand: with the limit reached, add to the cart, and open `/admin/orders` in a browser already signed in |
| R4 | `admin.spec.ts`: a try answered with 429, and one whose connection is dropped |
| R5 | `admin.spec.ts`: after the message, a wrong password, then the right one, with no failure message seen while the page opens |
| R6 | `admin.spec.ts`: both widths with the message showing, with the accessibility checks |

## Risks

- **The rule isn't in the repository,** so nothing here fails if someone deletes it or the action is renamed or moved. The README and decision 0017 name both, so a rename must be checked against the rule.
- **Vercel counts per region.** Someone whose tries reach several regions gets 10 in each. The long password covers this.
- **People on the same network share one limit.** A stranger on Thy's Wi-Fi could use up the tries, and Thy would wait up to 10 minutes. A browser already signed in isn't affected.
- **The free plan allows one rate-limit rule per project,** and this takes it. On the Pro plan, rate limiting is billed by use.
