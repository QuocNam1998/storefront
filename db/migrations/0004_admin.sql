-- Order status, hidden products and whether the store is open (decision 0014).

-- The default fills every order placed before this migration with 'new' (R25).
ALTER TABLE orders
  ADD COLUMN status TEXT NOT NULL DEFAULT 'new' CHECK (status IN ('new', 'confirmed', 'shipping', 'delivered', 'cancelled'));

ALTER TABLE products ADD COLUMN hidden BOOLEAN NOT NULL DEFAULT false;

-- Exactly one row: the primary key can only be true.
CREATE TABLE store_state (
  id BOOLEAN PRIMARY KEY DEFAULT true CHECK (id),
  open BOOLEAN NOT NULL DEFAULT true
);

INSERT INTO store_state DEFAULT VALUES;
