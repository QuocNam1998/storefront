-- A cart line can hold any quantity up to what's in stock, which the server checks, not at most 99 (decision 0016).
ALTER TABLE cart_items DROP CONSTRAINT cart_items_qty_check, ADD CONSTRAINT cart_items_qty_check CHECK (qty >= 1);
