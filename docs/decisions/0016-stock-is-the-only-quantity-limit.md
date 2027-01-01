# 0016. Stock is the only limit on a cart line's quantity

- **Status:** accepted
- **Date:** 2027-01-01
- **Raised by:** type-quantity

## Context

A cart line could hold at most 99 of a pack, a rule from before the store tracked stock. It was written in the store rules, in the server's cart code and in the check on `cart_items.qty` (decision 0009). Now that shoppers can type a quantity, 99 would stop them while the store still has more. David asked that shoppers can buy any amount.

## Decision

A cart line holds from 1 up to what the pack has in stock. There is no other limit. Migration `0005_no_quantity_limit.sql` changes the check on `cart_items.qty` from `BETWEEN 1 AND 99` to `>= 1`.

## Alternatives considered

- **A higher fixed limit, such as 999:** it would get in the way again as soon as the store stocks more, and David wants none.
- **No limit at all, even above stock:** checkout would have to refuse the order, because every line must be in stock.

## Consequences

- Stock counts must be right, since nothing else holds back a large order. One shopper can take all of a pack.
- Anything that shows a quantity needs room for more than two digits.
- An order's money columns are still `INT`, so an order above 2.147.483.647 ₫ can't be saved.
