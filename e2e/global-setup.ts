import { resetDatabase, sql } from './db'
import { ORDER } from './seed'

// Every browser test run starts from the starting catalog and one known order.
export default async function globalSetup() {
  await resetDatabase()
  const [pack] = await sql<{ id: number; name: string; slug: string; label: string; price: number }[]>`
    select v.id, p.name, p.slug, v.label, coalesce(v.deal_price, v.price) as price
    from product_variants v join products p on p.id = v.product_id where v.sku = ${ORDER.sku}`
  const subtotal = pack.price * ORDER.qty
  const [order] = await sql<{ id: number }[]>`
    insert into orders (code, shopper_id, name, phone, street, ward, province, subtotal, delivery, total)
    values (${ORDER.code}, gen_random_uuid(), ${ORDER.name}, ${ORDER.phone}, ${ORDER.street}, ${ORDER.ward}, ${ORDER.province},
      ${subtotal}, 20000, ${subtotal + 20000})
    returning id`
  await sql`
    insert into order_items (order_id, position, variant_id, product_name, product_slug, pack_label, unit_price, qty, line_total)
    values (${order.id}, 1, ${pack.id}, ${pack.name}, ${pack.slug}, ${pack.label}, ${pack.price}, ${ORDER.qty}, ${subtotal})`
  await sql.end()
}
