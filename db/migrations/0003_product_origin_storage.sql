-- Where each product comes from and how to store it, shown on its product page (decision 0011). Empty until entered.
ALTER TABLE products
  ADD COLUMN origin TEXT NOT NULL DEFAULT '',
  ADD COLUMN storage TEXT NOT NULL DEFAULT '';

-- Nước ép cam's storage note moves out of its description into its own field. A description already edited by hand is left alone.
UPDATE products
SET description = 'Nước cam ép nguyên chất, không thêm đường.', storage = 'Bảo quản lạnh'
WHERE slug = 'nuoc-ep-cam' AND description = 'Nước cam ép nguyên chất, không thêm đường. Bảo quản lạnh.';
