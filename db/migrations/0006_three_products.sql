-- The store sells three products: Soda chanh, already here, Dừa tươi and Hoa tươi (three-product-store R1, R9).

-- The other 23 opening products go for good, with their packs and cart lines. They're matched by id, because Thy can
-- edit names and slugs. Past orders keep their copied lines.
DELETE FROM products WHERE id BETWEEN 1 AND 24 AND id <> 12;

-- So do the opening categories this leaves empty, subcategories first. One that holds a product Thy added stays.
DELETE FROM categories c
WHERE c.id BETWEEN 1 AND 15 AND c.parent_id IS NOT NULL AND NOT EXISTS (SELECT FROM products p WHERE p.category_id = c.id);
DELETE FROM categories c
WHERE c.id BETWEEN 1 AND 15 AND c.parent_id IS NULL AND NOT EXISTS (SELECT FROM categories s WHERE s.parent_id = c.id);

INSERT INTO categories (name, slug, position)
SELECT new.name, new.slug, last.position + new.place
FROM (VALUES ('Trái cây', 'trai-cay', 1), ('Làm vườn & Nông trại', 'lam-vuon-nong-trai', 2)) AS new (name, slug, place),
  (SELECT coalesce(max(position), 0) AS position FROM categories WHERE parent_id IS NULL) last;

INSERT INTO categories (parent_id, name, slug, position)
SELECT parent.id, new.name, new.slug, 1
FROM (VALUES ('trai-cay', 'Trái cây tươi', 'trai-cay-tuoi'), ('lam-vuon-nong-trai', 'Hoa & cây cảnh', 'hoa-cay-canh')) AS new (parent, name, slug)
JOIN categories parent ON parent.slug = new.parent;

INSERT INTO products (category_id, name, slug, description, position)
SELECT sub.id, new.name, new.slug, new.description, last.position + new.place
FROM (VALUES
  ('trai-cay-tuoi', 'Dừa tươi', 'dua-tuoi', 'Dừa tươi nguyên quả, nước ngọt mát.', 1),
  ('hoa-cay-canh', 'Hoa tươi', 'hoa-tuoi', 'Hoa tươi theo mùa, bó sẵn.', 2)
) AS new (subcategory, name, slug, description, place)
JOIN categories sub ON sub.slug = new.subcategory,
  (SELECT coalesce(max(position), 0) AS position FROM products) last;

-- Prices and stock are placeholders until Thy enters the real ones in the admin pages.
INSERT INTO product_variants (product_id, sku, pack_size, pack_unit, item_label, label, price, stock, position)
SELECT p.id, new.sku, 1, 'item', new.item_label, new.label, new.price, 100, 1
FROM (VALUES
  ('dua-tuoi', 'dua-tuoi-1-qua', 'quả', '1 quả', 20000),
  ('hoa-tuoi', 'hoa-tuoi-1-bo', 'bó', '1 bó', 50000)
) AS new (product, sku, item_label, label, price)
JOIN products p ON p.slug = new.product;
