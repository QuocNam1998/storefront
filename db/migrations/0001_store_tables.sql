-- The store's tables, as decided in docs/decisions/0009-store-tables.md.

CREATE TABLE categories (
  id SERIAL PRIMARY KEY,
  parent_id INT REFERENCES categories(id),
  name TEXT NOT NULL,
  slug TEXT NOT NULL UNIQUE,
  position INT NOT NULL
);

CREATE TABLE products (
  id SERIAL PRIMARY KEY,
  category_id INT NOT NULL REFERENCES categories(id),
  name TEXT NOT NULL,
  slug TEXT NOT NULL UNIQUE,
  description TEXT NOT NULL DEFAULT '',
  brand TEXT,
  image_url TEXT,
  attributes JSONB NOT NULL DEFAULT '{}',
  position INT NOT NULL
);

CREATE TABLE product_variants (
  id SERIAL PRIMARY KEY,
  product_id INT NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  sku TEXT NOT NULL UNIQUE,
  barcode TEXT,
  sold_by TEXT NOT NULL DEFAULT 'each' CHECK (sold_by IN ('each', 'weight')),
  pack_size NUMERIC NOT NULL CHECK (pack_size > 0),
  pack_unit TEXT NOT NULL CHECK (pack_unit IN ('g', 'ml', 'item')),
  item_label TEXT,
  label TEXT NOT NULL,
  price INT NOT NULL CHECK (price > 0),
  deal_price INT CHECK (deal_price > 0 AND deal_price < price),
  stock INT NOT NULL DEFAULT 0 CHECK (stock >= 0),
  attributes JSONB NOT NULL DEFAULT '{}',
  is_active BOOLEAN NOT NULL DEFAULT true,
  position INT NOT NULL
);

CREATE TABLE cart_items (
  shopper_id UUID NOT NULL,
  variant_id INT NOT NULL REFERENCES product_variants(id) ON DELETE CASCADE,
  qty INT NOT NULL CHECK (qty BETWEEN 1 AND 99),
  added_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (shopper_id, variant_id)
);

-- Six digits that never repeat: THY-100000 to THY-999999.
CREATE SEQUENCE order_number_seq MINVALUE 100000 MAXVALUE 999999;

CREATE TABLE orders (
  id SERIAL PRIMARY KEY,
  number TEXT NOT NULL UNIQUE DEFAULT 'THY-' || nextval('order_number_seq'),
  code TEXT NOT NULL UNIQUE,
  shopper_id UUID NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  name TEXT NOT NULL,
  phone TEXT NOT NULL,
  email TEXT,
  street TEXT NOT NULL,
  ward TEXT NOT NULL,
  province TEXT NOT NULL,
  note TEXT,
  payment TEXT NOT NULL DEFAULT 'cod',
  subtotal INT NOT NULL,
  delivery INT NOT NULL,
  total INT NOT NULL
);

CREATE TABLE order_items (
  order_id INT NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  position INT NOT NULL,
  variant_id INT REFERENCES product_variants(id) ON DELETE SET NULL,
  product_name TEXT NOT NULL,
  product_slug TEXT NOT NULL,
  pack_label TEXT NOT NULL,
  unit_price INT NOT NULL,
  qty INT NOT NULL,
  line_total INT NOT NULL,
  PRIMARY KEY (order_id, position)
);
