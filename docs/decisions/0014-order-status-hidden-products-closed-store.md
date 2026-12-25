# 0014. Order status, hidden products and the closed store in the database

- **Status:** accepted
- **Date:** 2026-12-23
- **Raised by:** implement-admin-feature

## Context

implement-admin-feature adds three things the tables from [decision 0009](0009-store-tables.md) can't hold:

- an order's status, which Thy moves forward or cancels, and which shoppers see (R25, R28, R31)
- a product hidden from the store with all its details and packs kept (R17, R18)
- whether the store is open, which stays as Thy left it through restarts (R39), and which every shopper write must check, including a write sent straight to the server (R40)

Any later feature that reads orders, adds a shopper action that writes, or decides what's for sale needs to know these rules.

## Decision

Migration `0004_admin.sql`:

- **`orders.status TEXT NOT NULL DEFAULT 'new' CHECK (status IN ('new', 'confirmed', 'shipping', 'delivered', 'cancelled'))`.** Adding the column with a default fills every existing order with `new` (R25). The Vietnamese labels, the one step forward from each status, and which statuses keep the delivery promise are store rules, so they go in `src/lib/store.ts`.
- **`products.hidden BOOLEAN NOT NULL DEFAULT false`.**
- **`store_state`**, a table with exactly one row: `id BOOLEAN PRIMARY KEY DEFAULT true CHECK (id)` and `open BOOLEAN NOT NULL DEFAULT true`. The migration inserts the row.

Rules:

- **"For sale" gains a condition, and has one source.** A pack is for sale when it's active, sold by the pack, and its product isn't hidden. The condition is written once in `src/lib/db.ts`, as an SQL piece over the aliases `v` (pack) and `p` (product), and is used by the catalog read, cart reads and writes, and placing an order.
- **Every shopper action that writes checks the store is open first,** on the server. Today that's changing the cart and placing an order (`src/lib/actions.ts`). When it's closed, the action writes nothing and returns `'closed'`, and the browser shows the maintenance page.
- **Placing an order checks inside its transaction.** It reads `store_state ... FOR SHARE`, which waits for a closing that is under way. Closing (`UPDATE store_state`) waits for orders already under way. Once Thy's close has returned, no order can take stock.
- **While the store is closed, loading a cart writes nothing.** Lines no longer for sale are left out of what's returned but not deleted. An old browser cart isn't moved (R40).
- **Cancelling an order puts its stock back in the same transaction that changes its status,** and only if the order is still in the status Thy's page showed. Otherwise nothing changes (R29).

## Alternatives considered

- **A status history table:** a history of who changed what is a spec non-goal. One column is enough.
- **An `is_active` on products instead of `hidden`:** packs already use `is_active` for "this pack isn't sold". A different word on products keeps "hidden from the store, kept for later" distinct.
- **A key/value `settings` table:** there is one setting. A one-row table gives a real `BOOLEAN` and can't hold a second row by mistake.
- **The store's state in an environment variable or in memory:** changing an environment variable needs a redeploy, and memory is lost on restart (R39) and differs between Vercel's instances.
- **Checking the state with a separate read before every cart write:** cart writes do it this way, since a cart change in the instant of closing doesn't touch stock. Orders take stock, so they check inside the transaction.

## Consequences

- A new shopper action that writes must check the store is open, as `changeCart` and `placeOrder` do, or it will work while the store is closed.
- A new query that decides what a shopper can buy must use the shared for-sale piece, or hidden products will leak into it.
- Orders carry a status that shopper accounts can list later.
- Store pages read `store_state` on every request, one primary-key read added to the catalog's three.
