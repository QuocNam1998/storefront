import { expect, test, type Page } from '@playwright/test'
import { expectAccessibleAtBothWidths } from './accessible'
import { cartFor, sql } from './db'
import { answered, fillCheckout, placeOrder } from './shopper'

/** Puts lines straight into the saved cart, for tests that start at checkout. */
async function seedCart(page: Page, items: { sku: string; qty: number }[]) {
  await cartFor(page.context(), items)
  await page.goto('/checkout')
}

async function chooseProvince(page: Page, name: string) {
  await page.getByRole('combobox', { name: 'Tỉnh/Thành phố' }).click()
  await page.getByRole('option', { name, exact: true }).click()
}

/** How many orders the server holds under this name. */
async function ordersNamed(name: string): Promise<number> {
  const [row] = await sql<{ count: number }[]>`select count(*)::int as count from orders where name = ${name}`
  return row.count
}


test('Mua ngay puts the chosen pack and quantity in the cart and goes straight to checkout', async ({ page }) => {
  await page.goto('/p/nuoc-suoi-tinh-khiet')
  await page.getByRole('radio', { name: /Lốc 6 chai/ }).click()
  for (let i = 0; i < 2; i++) await page.getByRole('button', { name: 'Tăng số lượng' }).click()
  await page.getByRole('button', { name: 'Mua ngay' }).click()
  await expect(page).toHaveURL(/\/checkout$/)
  const summary = page.getByRole('complementary', { name: 'Tóm tắt đơn hàng' })
  await expect(summary.getByRole('listitem')).toHaveCount(1)
  await expect(summary.getByRole('listitem')).toContainText('3 × Nước suối tinh khiết')
  await expect(summary.getByRole('listitem')).toContainText('Lốc 6 chai')
})

test('a shopper orders one product from a tile and one from its product page', async ({ page }) => {
  await page.goto('/c/do-an-vat')
  const added = answered(page)
  await page.getByRole('article').filter({ hasText: 'Bánh quy bơ' }).getByRole('button', { name: /^Thêm/ }).click()
  await added

  await page.goto('/p/nuoc-suoi-tinh-khiet')
  await page.getByRole('radio', { name: /Lốc 6 chai/ }).click()
  await page.getByRole('button', { name: 'Thêm vào giỏ' }).click()
  await page.getByRole('dialog').getByRole('link', { name: 'Thanh toán' }).click()
  await expect(page).toHaveURL(/\/checkout$/)

  await fillCheckout(page)
  await placeOrder(page)

  await expect(page).toHaveURL(/\/order\/[\w-]{22}$/)
  const main = page.getByRole('main')
  await expect(main.getByRole('heading', { level: 1 })).toHaveText('Cảm ơn Nguyễn Thị Lan!')
  await expect(main).toContainText(/Mã đơn hàng THY-\d{6} Mới/)
  for (const text of [
    'Giao hàng trong 2 giờ',
    '090 123 4567',
    '12 Lê Lợi, Phường Bến Nghé, TP. Hồ Chí Minh',
    '1 × Bánh quy bơ',
    'Hộp 454 g',
    '1 × Nước suối tinh khiết',
    'Lốc 6 chai',
  ]) {
    await expect(main).toContainText(text)
  }
  // 89.000 + 28.000, plus 20.000 delivery below the free-delivery threshold.
  await expect(main.getByRole('definition').last()).toHaveText('137.000 ₫')
  await expect(page.getByRole('button', { name: 'Mở giỏ hàng, 0 món' })).toBeVisible()
})

test('26-cart-load-taken-for-add R1: waiting for an added product waits for the add, even when the page loads its cart later', async ({ page }) => {
  // Hold back the page's first request, which loads the cart, until add has been pressed.
  await page.addInitScript(() => {
    const send = window.fetch
    const pressed = new Promise((resolve) => window.addEventListener('add-pressed', resolve, { once: true }))
    window.fetch = async (...request) => {
      if (new Headers(request[1]?.headers).has('next-action')) await pressed
      return send(...request)
    }
  })
  await page.goto('/c/do-an-vat')
  const added = answered(page)
  await page.getByRole('article').filter({ hasText: 'Bánh quy bơ' }).getByRole('button', { name: /^Thêm/ }).click()
  await page.evaluate(() => window.dispatchEvent(new Event('add-pressed')))
  // An add sends the pack and how many of it.
  expect((await added)?.request().postData()).toMatch(/^\[\d+,1\]$/)
})

test('delivery is free from 300.000 ₫ and the total adds up', async ({ page }) => {
  await seedCart(page, [{ sku: 'gao-st25-tui-5kg', qty: 2 }])
  const summary = page.getByRole('complementary', { name: 'Tóm tắt đơn hàng' })
  await expect(summary).toContainText('Phí giao hàngMiễn phí')
  await expect(summary.getByRole('definition').last()).toHaveText('370.000 ₫')
})

test('checkout promises delivery in 2 hours and has no day or time to choose', async ({ page }) => {
  await seedCart(page, [{ sku: 'keo-deo-trai-cay-goi-100g', qty: 1 }])
  await expect(page.getByRole('main')).toContainText('Giao hàng trong 2 giờ')
  await expect(page.locator('input[type=date], input[type=time], input[type=datetime-local]')).toHaveCount(0)
})

test('an empty form lists 5 problems and focuses the name', async ({ page }) => {
  await seedCart(page, [{ sku: 'keo-deo-trai-cay-goi-100g', qty: 1 }])
  await placeOrder(page)
  await expect(page.getByRole('main').getByRole('alert')).toHaveText('5 trường cần được sửa trước khi đặt hàng.')
  for (const message of [
    'Vui lòng nhập họ và tên.',
    'Vui lòng nhập số điện thoại.',
    'Vui lòng nhập số nhà, tên đường.',
    'Vui lòng nhập phường/xã.',
    'Vui lòng chọn tỉnh/thành phố.',
  ]) {
    await expect(page.getByText(message)).toBeVisible()
  }
  await expect(page.getByLabel('Họ và tên')).toBeFocused()
  await expect(page.getByLabel(/Quận|Huyện|bưu/)).toHaveCount(0)
})

test('phone numbers start with 0 or +84 and have 9 more digits', async ({ page }) => {
  await seedCart(page, [{ sku: 'keo-deo-trai-cay-goi-100g', qty: 1 }])
  const phone = page.getByLabel('Số điện thoại')
  const rule = page.getByText('Số điện thoại gồm số 0 và 9 chữ số, hoặc +84 và 9 chữ số.')

  await phone.fill('12345')
  await placeOrder(page)
  await expect(rule).toBeVisible()

  await phone.fill('090 123 4567')
  await expect(rule).toBeHidden()
  await phone.fill('+84 90.123.4567')
  await expect(rule).toBeHidden()
})

test('choosing Khác asks for the province name', async ({ page }) => {
  await seedCart(page, [{ sku: 'keo-deo-trai-cay-goi-100g', qty: 1 }])
  await page.getByLabel('Họ và tên').fill('Trần Văn Minh')
  await page.getByLabel('Số điện thoại').fill('0901234567')
  await page.getByLabel('Số nhà, tên đường').fill('5 Trần Phú')
  await page.getByLabel('Phường/Xã').fill('Phường 1')
  await chooseProvince(page, 'Khác')
  await placeOrder(page)

  await expect(page.getByText('Vui lòng nhập tên tỉnh/thành phố.')).toBeVisible()
  await expect(page.getByLabel('Tên tỉnh/thành phố')).toBeFocused()
  await expect(page).toHaveURL(/\/checkout$/)
})

test('cash on delivery is the only way to pay, and the demo notice is shown', async ({ page }) => {
  await seedCart(page, [{ sku: 'keo-deo-trai-cay-goi-100g', qty: 1 }])
  const payment = page.getByRole('group', { name: 'Thanh toán' })
  await expect(payment).toContainText('Thanh toán khi nhận hàng (COD)')
  await expect(payment).toContainText('Đây là cửa hàng demo: không có thanh toán thật và đơn hàng sẽ không được giao.')
  await expect(page.getByRole('main')).not.toContainText('trình duyệt này')
  await expect(page.getByRole('main').getByRole('radio')).toHaveCount(0)
})

test('R12: the confirmation link has no order number and opens in any browser, but not with a code changed', async ({ page, browser }) => {
  await seedCart(page, [{ sku: 'keo-deo-trai-cay-goi-100g', qty: 2 }])
  await fillCheckout(page, 'Trần Văn Minh')
  await placeOrder(page)
  await expect(page).toHaveURL(/\/order\/[\w-]{22}$/)
  const link = page.url()
  expect(link).not.toContain('THY-')

  const elsewhere = await (await browser.newContext()).newPage()
  await elsewhere.goto(link)
  const main = elsewhere.getByRole('main')
  await expect(main.getByRole('heading', { level: 1 })).toHaveText('Cảm ơn Trần Văn Minh!')
  for (const text of ['090 123 4567', '12 Lê Lợi, Phường Bến Nghé, TP. Hồ Chí Minh', '2 × Kẹo dẻo trái cây', 'Gói 100 g']) {
    await expect(main).toContainText(text)
  }
  await expect(main.getByRole('definition').last()).toHaveText('56.000 ₫')

  const changed = link.slice(0, -1) + (link.endsWith('A') ? 'B' : 'A')
  await elsewhere.goto(changed)
  await expect(elsewhere.getByRole('heading', { level: 1 })).toHaveText('Không tìm thấy đơn hàng')
  await elsewhere.context().close()
})

test('R17: while the order is placed the button says so, and pressing it again places no second order', async ({ page }) => {
  const name = `Khách ${test.info().project.name} R17`
  await seedCart(page, [{ sku: 'keo-deo-trai-cay-goi-100g', qty: 1 }])
  await fillCheckout(page, name)
  await page.route('**/checkout', async (route) => {
    if (route.request().headers()['next-action']) await new Promise((resolve) => setTimeout(resolve, 1500))
    await route.continue()
  })
  await placeOrder(page)
  const button = page.getByRole('button', { name: 'Đang đặt hàng…' })
  await expect(button).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(page).toHaveURL(/\/order\/[\w-]{22}$/)
  expect(await ordersNamed(name)).toBe(1)
})

test('R17: when placing fails, the form and cart stay as they were and checkout says so', async ({ page }) => {
  const name = `Khách ${test.info().project.name} lỗi`
  await seedCart(page, [{ sku: 'keo-deo-trai-cay-goi-100g', qty: 1 }])
  await fillCheckout(page, name)
  await page.getByLabel('Ghi chú cho người giao hàng (không bắt buộc)').fill('Gọi trước khi giao')
  await page.route('**/checkout', (route) => (route.request().headers()['next-action'] ? route.abort() : route.continue()))
  await placeOrder(page)
  await expect(page.getByRole('alert').filter({ hasText: 'Chưa đặt được đơn hàng. Vui lòng thử lại.' })).toBeVisible()
  await expect(page.getByLabel('Họ và tên')).toHaveValue(name)
  await expect(page.getByLabel('Số điện thoại')).toHaveValue('090 123 4567')
  await expect(page.getByLabel('Ghi chú cho người giao hàng (không bắt buộc)')).toHaveValue('Gọi trước khi giao')
  await expect(page.getByRole('combobox', { name: 'Tỉnh/Thành phố' })).toContainText('TP. Hồ Chí Minh')
  await expect(page.getByRole('complementary', { name: 'Tóm tắt đơn hàng' })).toContainText('1 × Kẹo dẻo trái cây')
  await expect(page.getByRole('button', { name: 'Đặt hàng' })).toBeFocused()
  expect(await ordersNamed(name)).toBe(0)
  await expectAccessibleAtBothWidths(page)
})
