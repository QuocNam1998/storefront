import { expect, test, type Page } from '@playwright/test'
import { expectAccessibleAtBothWidths } from './accessible'
import { ADMIN_SIZES, signIn } from './admin'
import { cartFor, resetDatabase, setStoreOpen, sql } from './db'
import { tabTo } from './keyboard'
import { ORDER, seedOrder } from './seed'
import { fillCheckout, placeOrder } from './shopper'

// Every test here closes the store or changes the database, so each starts from the starting catalog with the store open.
test.beforeEach(resetDatabase)

const ADMIN_BANNER = 'Cửa hàng đang đóng. Khách xem được nhưng chưa đặt hàng được.'
const STORE_BANNER = 'Cửa hàng đang cập nhật, tạm thời chưa nhận đơn.'
const closeButton = (page: Page) => page.getByRole('button', { name: 'Đóng cửa hàng để cập nhật' })
const reopenButton = (page: Page) => page.getByRole('button', { name: 'Mở lại cửa hàng' })

async function storeIsOpen(): Promise<boolean> {
  const [row] = await sql<{ open: boolean }[]>`select open from store_state`
  return row.open
}

/** Every row a shopper or Thy can change, as text, to tell whether closing the store changed any. */
async function everything(): Promise<string> {
  const tables = ['categories', 'products', 'product_variants', 'orders', 'order_items', 'cart_items']
  const rows = await Promise.all(tables.map((t) => sql`select coalesce(json_agg(t order by t::text), '[]')::text as rows from ${sql(t)} t`))
  return rows.map(([r]) => r.rows).join('\n')
}

test('R37: an open store shows the close control and no banner, and pressing it closes the store at once', async ({ page }) => {
  await signIn(page)
  for (const path of ['/admin', '/admin/orders', '/admin/nonsense']) {
    await page.goto(path)
    await expect(closeButton(page), path).toBeVisible()
    await expect(page.getByText(ADMIN_BANNER)).toHaveCount(0)
  }
  let dialogs = 0
  page.on('dialog', () => dialogs++)
  await closeButton(page).click()
  await expect(page.getByText(ADMIN_BANNER)).toBeVisible()
  await expect(reopenButton(page)).toBeVisible()
  await expect(page.getByRole('alertdialog')).toHaveCount(0)
  expect(dialogs).toBe(0)
  expect(await storeIsOpen()).toBe(false)
  await page.goto('/admin/orders')
  await expect(page.getByText(ADMIN_BANNER)).toBeVisible()
  await expect(reopenButton(page)).toBeVisible()
})

test('R38: while closed, every store page shows as usual with the banner, and the admin pages don’t', async ({ page }) => {
  await seedOrder()
  await cartFor(page.context(), [{ sku: 'nuoc-suoi-tinh-khiet-chai-500ml', qty: 2 }])
  await setStoreOpen(false)
  for (const [path, heading] of [
    ['/', 'Giao hàng trong 2 giờ'],
    ['/c/nuoc-uong', 'Nước uống'],
    ['/deals', 'Ưu đãi'],
    ['/search?q=banh', 'Kết quả cho “banh”'],
    ['/p/nuoc-suoi-tinh-khiet', 'Nước suối tinh khiết'],
    ['/cart', 'Giỏ hàng'],
    ['/checkout', 'Thanh toán'],
    [`/order/${ORDER.code}`, `Cảm ơn ${ORDER.name}!`],
  ]) {
    await page.goto(path)
    await expect(page.getByRole('heading', { level: 1 }), path).toHaveText(heading)
    await expect(page.getByText(STORE_BANNER), path).toBeVisible()
  }
  await signIn(page, '/admin/orders')
  await expect(page.getByText(ADMIN_BANNER)).toBeVisible()
  await expect(page.getByText(STORE_BANNER)).toHaveCount(0)
  await page.goto('/admin/sign-in')
  await expect(page.getByText(STORE_BANNER)).toHaveCount(0)
})

test('R43: the store banner fits both widths and passes axe', async ({ page }) => {
  await setStoreOpen(false)
  await page.goto('/')
  await expect(page.getByText(STORE_BANNER)).toBeVisible()
  await expectAccessibleAtBothWidths(page, ADMIN_SIZES)
})

test('R44: a closed store’s pages answer with their usual status and content, and the banner', async ({ request }) => {
  await setStoreOpen(false)
  for (const [path, content] of [
    ['/', 'Giao hàng trong 2 giờ'],
    ['/p/nuoc-suoi-tinh-khiet', 'Nước suối tinh khiết'],
  ]) {
    const response = await request.get(path)
    expect(response.status(), path).toBe(200)
    const html = await response.text()
    expect(html, path).toContain(content)
    expect(html, path).toContain(STORE_BANNER)
    expect(html, path).not.toMatch(/<h1[^>]*>Cửa hàng đang cập nhật</)
  }
})

test('R39: the store stays closed through sign-out and sign-in, and reopening brings the store back', async ({ page, context }) => {
  await signIn(page)
  await closeButton(page).click()
  await expect(reopenButton(page)).toBeVisible()
  await page.getByRole('button', { name: 'Đăng xuất' }).click()
  await signIn(page)
  await expect(page.getByText(ADMIN_BANNER)).toBeVisible()
  await reopenButton(page).click()
  await expect(closeButton(page)).toBeVisible()
  await expect(page.getByText(ADMIN_BANNER)).toHaveCount(0)

  const shopper = await context.newPage()
  await shopper.goto('/')
  await expect(shopper.getByRole('heading', { level: 1 })).toHaveText('Giao hàng trong 2 giờ')
  await expect(shopper.getByText(STORE_BANNER)).toHaveCount(0)
  await shopper.getByRole('button', { name: 'Thêm Nước suối tinh khiết vào giỏ' }).click()
  await expect(shopper.getByRole('banner').getByRole('button', { name: 'Mở giỏ hàng, 1 món' })).toBeVisible()
})

test('R41: closing and reopening the store changes no product, pack, category, order, stock or cart', async ({ page }) => {
  await seedOrder()
  await cartFor(page.context(), [{ sku: 'nuoc-suoi-tinh-khiet-chai-500ml', qty: 2 }])
  const before = await everything()
  await signIn(page)
  await closeButton(page).click()
  await expect(reopenButton(page)).toBeVisible()
  expect(await everything()).toBe(before)
  await reopenButton(page).click()
  await expect(closeButton(page)).toBeVisible()
  expect(await everything()).toBe(before)
})

test('R41: with the store closed, every admin form and the order controls work as they do with it open', async ({ page }) => {
  await seedOrder()
  await setStoreOpen(false)
  await signIn(page)
  const main = page.getByRole('main')
  const field = (label: string) => page.getByLabel(label, { exact: true })
  const save = async () => {
    await page.getByRole('button', { name: 'Lưu' }).click()
    await expect(main.getByRole('status').filter({ hasText: /Đã lưu|Không lưu/ })).toHaveText('Đã lưu.')
  }

  await page.goto('/admin/products/9')
  await field('Xuất xứ (không bắt buộc)').fill('Việt Nam')
  await save()
  await page.getByRole('button', { name: 'Ẩn sản phẩm' }).click()
  await expect(page.getByRole('button', { name: 'Hiện lại sản phẩm' })).toBeVisible()
  await page.getByRole('button', { name: 'Xuống Chai 500 ml' }).click()
  await expect(main.getByRole('region', { name: 'Gói' }).getByRole('listitem').getByRole('link').first()).toHaveText('Lốc 6 chai')

  await page.goto('/admin/products/9/packs/11')
  await field('Giá (₫)').fill('6.000')
  await save()

  await page.goto('/admin/categories/new?parent=nuoc-uong')
  await field('Tên danh mục').fill('Cà phê')
  await save()
  await page.goto('/admin/categories')
  await main.getByRole('button', { name: 'Lên Cà phê' }).click()
  await expect(main.getByRole('region', { name: 'Nước uống' }).getByRole('listitem').nth(3)).toContainText('Cà phê')

  await page.goto(`/admin/orders/${ORDER.number}`)
  await main.getByRole('region', { name: 'Trạng thái' }).getByRole('button', { name: 'Đã xác nhận', exact: true }).click()
  await expect(main.getByRole('region', { name: 'Trạng thái' }).getByRole('heading')).toHaveText('Trạng thái Đã xác nhận')

  const [pack] = await sql`select price, position from product_variants where id = 11`
  expect(pack).toEqual({ price: 6000, position: 2 })
  const [product] = await sql`select origin, hidden from products where id = 9`
  expect(product).toEqual({ origin: 'Việt Nam', hidden: true })
  expect((await sql`select status from orders where code = ${ORDER.code}`)[0].status).toBe('confirmed')
  expect(await storeIsOpen()).toBe(false)
  await expect(page.getByText(ADMIN_BANNER)).toBeVisible()
})

test('R42: a tab showing a stale open store, asked to close it, leaves it closed and shows it closed', async ({ page, context }) => {
  await signIn(page)
  const other = await context.newPage()
  await other.goto('/admin')
  await expect(closeButton(other)).toBeVisible()
  await closeButton(page).click()
  await expect(reopenButton(page)).toBeVisible()
  await closeButton(other).click()
  await expect(other.getByText(ADMIN_BANNER)).toBeVisible()
  await expect(reopenButton(other)).toBeVisible()
  expect(await storeIsOpen()).toBe(false)
})

test.describe('R40, R43: a shopper write while closed is refused with the maintenance page', () => {
  const MAINTENANCE = 'Cửa hàng đang cập nhật'
  const cartButton = (page: Page, count: number) => page.getByRole('banner').getByRole('button', { name: `Mở giỏ hàng, ${count} món` })
  const cartRows = () => sql`select variant_id, qty from cart_items order by shopper_id, variant_id`

  async function expectMaintenancePage(page: Page) {
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(MAINTENANCE)
    await expect(page.getByRole('heading', { level: 1 })).toBeFocused()
    await expect(page.getByRole('main')).toContainText('Vui lòng quay lại sau ít phút.')
    await expect(page.getByRole('button', { name: 'Tải lại' })).toBeVisible()
    await expect(page.getByText('Cửa hàng của Thy')).toBeVisible()
    await expect(page.getByRole('link')).toHaveCount(0)
    await expect(page.getByRole('searchbox')).toHaveCount(0)
  }

  test('adding from a tile saves nothing, and Tải lại brings back the page with the cart as it was', async ({ page }) => {
    await cartFor(page.context(), [{ sku: 'nuoc-suoi-tinh-khiet-chai-500ml', qty: 2 }])
    await page.goto('/c/nuoc-uong')
    await expect(cartButton(page, 2)).toBeVisible()
    await setStoreOpen(false)
    const before = await cartRows()
    await page.getByRole('button', { name: 'Thêm Nước khoáng thiên nhiên vào giỏ' }).click()
    await expectMaintenancePage(page)
    expect(await cartRows()).toEqual(before)
    await page.getByRole('button', { name: 'Tải lại' }).click()
    await expect(page).toHaveURL('/c/nuoc-uong')
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Nước uống')
    await expect(page.getByText(STORE_BANNER)).toBeVisible()
    await expect(cartButton(page, 2)).toBeVisible()
  })

  test('typing a quantity saves nothing and opens the maintenance page (type-quantity R7)', async ({ page }) => {
    await cartFor(page.context(), [{ sku: 'nuoc-suoi-tinh-khiet-chai-500ml', qty: 2 }])
    await page.goto('/cart')
    const field = page.getByRole('main').getByRole('textbox')
    await expect(field).toHaveValue('2')
    await setStoreOpen(false)
    const before = await cartRows()
    await field.fill('23')
    await field.press('Enter')
    await expectMaintenancePage(page)
    expect(await cartRows()).toEqual(before)
  })

  test('Mua ngay saves nothing, and Tải lại brings back the product page, not checkout', async ({ page }) => {
    await page.goto('/p/nuoc-suoi-tinh-khiet')
    await expect(cartButton(page, 0)).toBeVisible()
    await setStoreOpen(false)
    await page.getByRole('button', { name: 'Mua ngay' }).click()
    await expectMaintenancePage(page)
    expect(await cartRows()).toEqual([])
    await page.getByRole('button', { name: 'Tải lại' }).click()
    await expect(page).toHaveURL('/p/nuoc-suoi-tinh-khiet')
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Nước suối tinh khiết')
  })

  test('a checkout filled in before the close saves no order and takes no stock', async ({ page }) => {
    await cartFor(page.context(), [{ sku: 'nuoc-suoi-tinh-khiet-chai-500ml', qty: 2 }])
    await page.goto('/checkout')
    await fillCheckout(page)
    await setStoreOpen(false)
    await placeOrder(page)
    await expectMaintenancePage(page)
    const [orders] = await sql<{ count: number }[]>`select count(*)::int as count from orders`
    expect(orders.count).toBe(0)
    const [bottle] = await sql<{ stock: number }[]>`select stock from product_variants where sku = 'nuoc-suoi-tinh-khiet-chai-500ml'`
    expect(bottle.stock).toBe(100)
    await page.getByRole('button', { name: 'Tải lại' }).click()
    await expect(page).toHaveURL('/checkout')
    await expect(page.getByLabel('Họ và tên')).toHaveValue('')
  })

  test('the maintenance page fits both widths, passes axe, logs nothing, and Tải lại works from the keyboard', async ({ page }) => {
    const problems: string[] = []
    page.on('console', (m) => {
      if (['error', 'warning'].includes(m.type())) problems.push(`${m.type()}: ${m.text().slice(0, 200)}`)
    })
    await page.goto('/c/nuoc-uong')
    await expect(cartButton(page, 0)).toBeVisible()
    await setStoreOpen(false)
    await page.getByRole('button', { name: 'Thêm Nước khoáng thiên nhiên vào giỏ' }).click()
    await expectMaintenancePage(page)
    await expectAccessibleAtBothWidths(page, ADMIN_SIZES)
    await tabTo(page, page.getByRole('button', { name: 'Tải lại' }))
    await page.keyboard.press('Enter')
    await expect(page).toHaveURL('/c/nuoc-uong')
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Nước uống')
    expect(problems).toEqual([])
  })
})
