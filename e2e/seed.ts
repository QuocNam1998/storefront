import type { Page } from '@playwright/test'
import { cartFor, sql } from './db'

/**
 * The order the browser tests' database starts with (global-setup.ts), so the page list has a confirmation to open
 * and the admin pages an order with every detail filled in.
 */
export const ORDER = {
  code: 'Kd8mQ2vX9pLr4TnW7yBz1A',
  // The first number a freshly reset database gives an order.
  number: 'THY-100000',
  name: 'Nguyễn Thị Lan',
  phone: '090 123 4567',
  email: 'lan.nguyen@example.com',
  street: '12 Lê Lợi',
  ward: 'Phường Bến Nghé',
  province: 'TP. Hồ Chí Minh',
  note: 'Gọi trước khi giao',
  sku: 'banh-quy-bo-hop-454g',
  qty: 2,
}

export const PAGES = [
  '/',
  '/c/do-an-vat',
  '/c/nuoc-uong',
  '/c/nhu-yeu-pham',
  '/deals',
  '/search?q=banh',
  '/search?q=xyz123',
  '/p/hat-dieu-rang-muoi',
  '/p/dau-goi',
  '/cart',
  '/checkout',
  `/order/${ORDER.code}`,
  // An old link from when orders were kept in the browser, now not found (R13, R30).
  '/order/THY-123456',
  '/khong-co-trang-nay',
]

/** Every page opens with a cart line, so the cart and checkout have content. */
export async function seed(page: Page) {
  await cartFor(page.context(), [{ sku: 'hat-dieu-rang-muoi-hu-250g', qty: 1 }])
}

/** Inserts ORDER as orders were saved before they had a status, so the database gives it its default (R25). */
export async function seedOrder() {
  const [pack] = await sql<{ id: number; name: string; slug: string; label: string; price: number }[]>`
    select v.id, p.name, p.slug, v.label, coalesce(v.deal_price, v.price) as price
    from product_variants v join products p on p.id = v.product_id where v.sku = ${ORDER.sku}`
  const subtotal = pack.price * ORDER.qty
  const [order] = await sql<{ id: number }[]>`
    insert into orders (code, shopper_id, name, phone, email, street, ward, province, note, subtotal, delivery, total)
    values (${ORDER.code}, gen_random_uuid(), ${ORDER.name}, ${ORDER.phone}, ${ORDER.email}, ${ORDER.street}, ${ORDER.ward},
      ${ORDER.province}, ${ORDER.note}, ${subtotal}, 20000, ${subtotal + 20000})
    returning id`
  await sql`
    insert into order_items (order_id, position, variant_id, product_name, product_slug, pack_label, unit_price, qty, line_total)
    values (${order.id}, 1, ${pack.id}, ${pack.name}, ${pack.slug}, ${pack.label}, ${pack.price}, ${ORDER.qty}, ${subtotal})`
}
