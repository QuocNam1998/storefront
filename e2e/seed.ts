import type { Page } from '@playwright/test'
import { cartFor } from './db'

/** The order the browser tests' database starts with (global-setup.ts), so the page list has a confirmation to open. */
export const ORDER = {
  code: 'Kd8mQ2vX9pLr4TnW7yBz1A',
  name: 'Nguyễn Thị Lan',
  phone: '090 123 4567',
  street: '12 Lê Lợi',
  ward: 'Phường Bến Nghé',
  province: 'TP. Hồ Chí Minh',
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
