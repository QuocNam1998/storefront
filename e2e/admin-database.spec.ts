import { randomUUID } from 'node:crypto'
import { expect, test, type Locator, type Page } from '@playwright/test'
import { TEST_ADMIN_PASSWORD } from '../db/db.mjs'
import { expectAccessibleAtBothWidths } from './accessible'
import { ADMIN_SIZES, choosePhoto, photoSection, servePhotos, sharp, signIn, storeLink, unsavedNotice } from './admin'
import { cartFor, resetDatabase, sql, updatePack, updateProduct } from './db'
import { PHOTO_PORT } from './photo-store.mjs'
import { ORDER, seedOrder } from './seed'
import { tabTo } from './keyboard'
import { fillCheckout, placeOrder } from './shopper'

// Every test here changes the database, so each starts from the starting catalog.
test.beforeEach(resetDatabase)

const PROMISE = 'Giao hàng trong 2 giờ'

test.describe('R25, R30, R31: the shopper’s order page shows the order’s status', () => {
  const setStatus = (status: string) => sql`update orders set status = ${status} where code = ${ORDER.code}`

  test('an order saved before statuses existed is Mới, and the promise shows only while Mới or Đã xác nhận', async ({ page }) => {
    await seedOrder()
    const main = page.getByRole('main')
    await page.goto(`/order/${ORDER.code}`)
    await expect(main).toContainText(/Mã đơn hàng THY-\d{6} Mới/)
    await expect(main).toContainText(`${PROMISE}.`)

    await setStatus('confirmed')
    await page.reload()
    await expect(main).toContainText(/THY-\d{6} Đã xác nhận/)
    await expect(main).toContainText(`${PROMISE}.`)

    await setStatus('shipping')
    await page.reload()
    await expect(main).toContainText(/THY-\d{6} Đang giao/)
    await expect(main).not.toContainText(PROMISE)

    await setStatus('cancelled')
    await page.reload()
    await expect(main).toContainText(/THY-\d{6} Đã hủy/)
    await expect(main).not.toContainText(PROMISE)
    await expect(main.getByRole('heading', { level: 1 })).toHaveText(`Cảm ơn ${ORDER.name}!`)
    for (const text of [ORDER.phone, `${ORDER.street}, ${ORDER.ward}, ${ORDER.province}`, '2 × Bánh quy bơ', 'Thanh toán khi nhận hàng (COD)']) {
      await expect(main).toContainText(text)
    }
  })
})

test.describe('R18: a hidden product leaves the store', () => {
  const heading = (page: Page, name: string) => page.getByRole('heading', { level: 3, name, exact: true })
  const sidebar = (page: Page) => page.getByRole('navigation', { name: 'Danh mục' }).first()

  test('it leaves every list and count, its page is not found, and carts and checkout drop it', async ({ page }) => {
    await updatePack('dau-goi-chai-650ml', { stock: 10 })
    await cartFor(page.context(), [
      { sku: 'dau-goi-chai-650ml', qty: 1 },
      { sku: 'kem-danh-rang-tuyp-180g', qty: 1 },
    ])
    await page.goto('/checkout')
    await expect(page.getByRole('complementary', { name: 'Tóm tắt đơn hàng' })).toContainText('Dầu gội')
    await fillCheckout(page)
    await updateProduct('dau-goi', { hidden: true })
    await placeOrder(page)
    await expect(page.getByText('Dầu gội – Chai 650 ml: không còn bán')).toBeFocused()
    const [orders] = await sql<{ count: number }[]>`select count(*)::int as count from orders`
    expect(orders.count).toBe(0)

    for (const path of ['/', '/c/nhu-yeu-pham', '/search?q=dau%20goi']) {
      await page.goto(path)
      await expect(page.getByRole('main').getByRole('heading', { level: 1 })).toBeVisible()
      await expect(heading(page, 'Dầu gội')).toHaveCount(0)
    }
    await page.goto('/')
    await expect(sidebar(page).getByRole('link', { name: /^Nhu yếu phẩm/ })).toHaveText(/7$/)
    await page.goto('/deals')
    await expect(heading(page, 'Hạt điều rang muối')).toBeVisible()
    await expect(heading(page, 'Dầu gội')).toHaveCount(0)
    expect((await page.goto('/p/dau-goi'))?.status()).toBe(404)
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Không tìm thấy trang')
    await page.goto('/cart')
    await expect(page.getByRole('main')).toContainText('Kem đánh răng')
    await expect(page.getByRole('main')).not.toContainText('Dầu gội')

    // Showing it again brings it back to the store, but not to the cart that dropped it.
    await updateProduct('dau-goi', { hidden: false })
    await page.goto('/')
    await expect(heading(page, 'Dầu gội')).toBeVisible()
    await page.goto('/cart')
    await expect(page.getByRole('main')).not.toContainText('Dầu gội')
  })
})

const statusBox = (page: Page) => page.getByRole('region', { name: 'Trạng thái' })
const statusHeading = (page: Page) => statusBox(page).getByRole('heading')
const cancelDialog = (page: Page, number: string) => page.getByRole('alertdialog', { name: `Hủy đơn ${number}?` })

async function stockOf(sku: string): Promise<number> {
  const [row] = await sql<{ stock: number }[]>`select stock from product_variants where sku = ${sku}`
  return row.stock
}

const BOTTLE = 'nuoc-suoi-tinh-khiet-chai-500ml'

/** Places an order for 2 Chai 500 ml of Nước suối tinh khiết through checkout, and returns its number and link code. */
async function orderTwoBottles(page: Page): Promise<{ number: string; code: string }> {
  await cartFor(page.context(), [{ sku: BOTTLE, qty: 2 }])
  await page.goto('/checkout')
  await fillCheckout(page)
  await placeOrder(page)
  await expect(page).toHaveURL(/\/order\//)
  const [order] = await sql<{ number: string; code: string }[]>`select number, code from orders`
  return order
}

/** Presses Hủy đơn, then Hủy đơn again in the dialog. */
async function cancelOrder(page: Page, number: string) {
  await statusBox(page).getByRole('button', { name: 'Hủy đơn' }).click()
  await cancelDialog(page, number).getByRole('button', { name: 'Hủy đơn' }).click()
}

test.describe('R26, R33: the orders list', () => {
  const rows = (page: Page) => page.getByRole('main').getByRole('listitem').filter({ hasText: /THY-/ })
  const filters = (page: Page) => page.getByRole('navigation', { name: 'Lọc theo trạng thái' })

  /** Orders a minute apart, the newest last, so their numbers run THY-100000 up to the newest. */
  async function insertOrders(count: number, status: (i: number) => string) {
    const orders = Array.from({ length: count }, (_, i) => ({
      code: `admin-list-${i}`,
      shopper_id: randomUUID(),
      created_at: new Date(Date.UTC(2026, 11, 1) + i * 60_000),
      name: `Khách ${i}`,
      phone: `091 000 ${String(i).padStart(4, '0')}`,
      street: '12 Lê Lợi',
      ward: 'Phường Bến Nghé',
      province: 'TP. Hồ Chí Minh',
      status: status(i),
      subtotal: 5000,
      delivery: 20000,
      total: 25000,
    }))
    await sql`insert into orders ${sql(orders)}`
  }

  test('no orders at all says so', async ({ page }) => {
    await signIn(page, '/admin/orders')
    await expect(page.getByRole('main')).toContainText('Chưa có đơn hàng nào.')
    await expect(rows(page)).toHaveCount(0)
  })

  test('60 orders come as the newest 50, then the other 10; the filter survives a reload, and a number search lists that order only', async ({ page }) => {
    await insertOrders(60, (i) => (i % 10 === 0 ? 'delivered' : 'new'))
    await signIn(page, '/admin/orders?status=all')
    await expect(rows(page)).toHaveCount(50)
    await expect(rows(page).first()).toContainText('THY-100059')
    await expect(rows(page).first()).toContainText('01/12/2026 07:59')
    await expect(page.getByRole('link', { name: 'Đơn mới hơn' })).toHaveCount(0)
    await page.getByRole('link', { name: 'Đơn cũ hơn' }).click()
    await expect(page).toHaveURL('/admin/orders?status=all&page=2')
    await expect(rows(page)).toHaveCount(10)
    await expect(rows(page).last()).toContainText('THY-100000')
    await expect(page.getByRole('link', { name: 'Đơn cũ hơn' })).toHaveCount(0)
    await expect(page.getByRole('link', { name: 'Đơn mới hơn' })).toBeVisible()

    await filters(page).getByRole('link', { name: 'Đã giao' }).click()
    await expect(page).toHaveURL('/admin/orders?status=delivered')
    await expect(rows(page)).toHaveCount(6)
    await page.reload()
    await expect(filters(page).getByRole('link', { name: 'Đã giao' })).toHaveAttribute('aria-current', 'true')
    await expect(rows(page)).toHaveCount(6)
    const search = page.getByRole('searchbox', { name: 'Tìm theo mã đơn hoặc số điện thoại' })
    await search.fill('THY-100010')
    await search.press('Enter')
    await expect(page).toHaveURL('/admin/orders?status=delivered&q=THY-100010')
    await expect(rows(page)).toHaveCount(1)
    await expect(rows(page)).toContainText('THY-100010')
  })
})

test.describe('R28, R29, R30, R31, R35: moving an order on', () => {
  const PROMISE = 'Giao hàng trong 2 giờ'

  test('Mới moves one step at a time to Đã giao, which no control changes, and the shopper sees each status', async ({ page }) => {
    await seedOrder()
    await signIn(page, `/admin/orders/${ORDER.number}`)
    const shopper = await page.context().newPage()
    for (const next of ['Đã xác nhận', 'Đang giao', 'Đã giao']) {
      await statusBox(page).getByRole('button', { name: next, exact: true }).click()
      await expect(statusHeading(page)).toHaveText(`Trạng thái ${next}`)
      await expect(statusHeading(page)).toBeFocused()
      await shopper.goto(`/order/${ORDER.code}`)
      await expect(shopper.getByRole('main')).toContainText(`${ORDER.number} ${next}`)
      if (next === 'Đã xác nhận') await expect(shopper.getByRole('main')).toContainText(PROMISE)
      else await expect(shopper.getByRole('main')).not.toContainText(PROMISE)
    }
    await expect(statusBox(page).getByRole('button')).toHaveCount(0)
    await page.reload()
    await expect(statusHeading(page)).toHaveText('Trạng thái Đã giao')
    await expect(statusBox(page).getByRole('button')).toHaveCount(0)
  })

  test('cancelling a Đang giao order asks first: Không and Esc change nothing and give focus back, Hủy đơn makes it final', async ({ page }) => {
    await seedOrder()
    await sql`update orders set status = 'shipping' where code = ${ORDER.code}`
    await signIn(page, `/admin/orders/${ORDER.number}`)
    const cancel = statusBox(page).getByRole('button', { name: 'Hủy đơn' })
    const dialog = cancelDialog(page, ORDER.number)

    await cancel.click()
    await expect(dialog).toBeVisible()
    await expect(dialog.getByRole('button', { name: 'Không' })).toBeFocused()
    await dialog.getByRole('button', { name: 'Không' }).click()
    await expect(dialog).toHaveCount(0)
    await expect(cancel).toBeFocused()

    await page.keyboard.press('Enter')
    await expect(dialog).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(dialog).toHaveCount(0)
    await expect(cancel).toBeFocused()
    await expect(statusHeading(page)).toHaveText('Trạng thái Đang giao')
    expect(await stockOf(ORDER.sku)).toBe(100)

    await cancelOrder(page, ORDER.number)
    await expect(statusHeading(page)).toHaveText('Trạng thái Đã hủy')
    await expect(statusHeading(page)).toBeFocused()
    await expect(statusBox(page).getByRole('button')).toHaveCount(0)
    const shopper = await page.context().newPage()
    await shopper.goto(`/order/${ORDER.code}`)
    await expect(shopper.getByRole('main')).toContainText(`${ORDER.number} Đã hủy`)
    await expect(shopper.getByRole('main')).not.toContainText(PROMISE)
  })

  test('cancelling puts the stock back: 98 left after an order for 2 Chai 500 ml, 100 after cancelling it', async ({ page }) => {
    const order = await orderTwoBottles(page)
    expect(await stockOf(BOTTLE)).toBe(98)
    await signIn(page, `/admin/orders/${order.number}`)
    await cancelOrder(page, order.number)
    await expect(statusHeading(page)).toHaveText('Trạng thái Đã hủy')
    expect(await stockOf(BOTTLE)).toBe(100)
  })

  test('R4: a press after the sign-in has ended goes to the sign-in page and leaves the order alone', async ({ page }) => {
    await seedOrder()
    await signIn(page, `/admin/orders/${ORDER.number}`)
    await page.context().clearCookies({ name: 'thy-admin' })
    await statusBox(page).getByRole('button', { name: 'Đã xác nhận', exact: true }).click()
    await expect(page).toHaveURL('/admin/sign-in')
    const [row] = await sql<{ status: string }[]>`select status from orders where code = ${ORDER.code}`
    expect(row.status).toBe('new')
  })

  test('a change made in another tab first leaves the order alone, and the page shows it as it now is', async ({ page }) => {
    await seedOrder()
    await signIn(page, `/admin/orders/${ORDER.number}`)
    const other = await page.context().newPage()
    await other.goto(`/admin/orders/${ORDER.number}`)
    await cancelOrder(other, ORDER.number)
    await expect(statusHeading(other)).toHaveText('Trạng thái Đã hủy')
    const stock = await stockOf(ORDER.sku)

    await statusBox(page).getByRole('button', { name: 'Đã xác nhận', exact: true }).click()
    await expect(statusBox(page).getByRole('status')).toHaveText('Đơn hàng vừa được cập nhật ở nơi khác.')
    await expect(statusHeading(page)).toHaveText('Trạng thái Đã hủy')
    await expect(statusBox(page).getByRole('button')).toHaveCount(0)
    const [row] = await sql<{ status: string }[]>`select status from orders where code = ${ORDER.code}`
    expect(row.status).toBe('cancelled')
    expect(await stockOf(ORDER.sku)).toBe(stock)
  })
})

test.describe('R4, R6, R7, R8, R9, R13, R15, R17, R18: products', () => {
  const field = (page: Page, label: string) => page.getByLabel(label, { exact: true })
  const save = (page: Page) => page.getByRole('button', { name: 'Lưu' })
  const saved = (page: Page) => page.getByRole('main').getByRole('status').filter({ hasText: /Đã lưu|Không lưu/ })
  const productRow = (page: Page, name: string) => page.getByRole('main').getByRole('listitem').filter({ has: page.getByRole('link', { name, exact: true }) })

  test('hiding asks nothing, marks the product Đã ẩn in the list and takes it out of the store; showing it brings it back as it was', async ({ page }) => {
    await signIn(page, '/admin/products/22')
    const before = await sql`select * from products where id = 22`
    await page.getByRole('button', { name: 'Ẩn sản phẩm' }).click()
    await expect(page.getByRole('region', { name: 'Hiển thị trong cửa hàng' }).getByRole('status')).toHaveText('Đã ẩn khỏi cửa hàng.')
    await expect(page.getByRole('alertdialog')).toHaveCount(0)
    await page.goto('/admin/products')
    await expect(productRow(page, 'Dầu gội')).toContainText('Đã ẩn')
    await expect(page.getByRole('main').getByRole('listitem')).toHaveCount(24)
    expect((await page.goto('/p/dau-goi'))?.status()).toBe(404)

    await page.goto('/admin/products/22')
    await page.getByRole('button', { name: 'Hiện lại sản phẩm' }).click()
    await expect(page.getByRole('button', { name: 'Ẩn sản phẩm' })).toBeVisible()
    expect(await sql`select * from products where id = 22`).toEqual(before)
    expect((await page.goto('/p/dau-goi'))?.status()).toBe(200)
  })

  test('adding a product refuses an empty name with focus on it, then saves, stays on the page as its edit page, and lists it', async ({ page }) => {
    await signIn(page, '/admin/products/new')
    await page.getByRole('combobox', { name: 'Danh mục con' }).click()
    await page.getByRole('option', { name: 'Trà', exact: true }).click()
    await save(page).click()
    await expect(field(page, 'Tên sản phẩm')).toBeFocused()
    await expect(field(page, 'Tên sản phẩm')).toHaveAccessibleDescription('Vui lòng nhập tên sản phẩm.')
    await expect(field(page, 'Đường dẫn')).toHaveAccessibleDescription('Vui lòng nhập đường dẫn.')
    expect((await sql`select count(*)::int as count from products`)[0].count).toBe(24)

    await field(page, 'Tên sản phẩm').fill('Trà ô long')
    await field(page, 'Mô tả (không bắt buộc)').fill('Trà ô long đóng chai, vị dịu.')
    await save(page).click()
    await expect(saved(page)).toHaveText('Đã lưu.')
    const [product] = await sql<{ id: number; slug: string; position: number }[]>`select id, slug, position from products where name = 'Trà ô long'`
    expect(product).toMatchObject({ slug: 'tra-o-long', position: 25 })
    await expect(page).toHaveURL(`/admin/products/${product.id}`)
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Trà ô long')
    await expect(page.getByRole('button', { name: 'Ẩn sản phẩm' })).toBeVisible()

    // A second save changes the same product rather than adding another.
    await field(page, 'Xuất xứ (không bắt buộc)').fill('Việt Nam')
    await save(page).click()
    await expect(saved(page)).toHaveText('Đã lưu.')
    expect((await sql`select count(*)::int as count from products`)[0].count).toBe(25)
    await page.goto('/admin/products?category=tra')
    await expect(page.getByRole('main').getByRole('listitem').getByRole('link')).toHaveText(['Trà xanh không đường', 'Trà ô long'])
    await expect(productRow(page, 'Trà ô long')).toContainText('Không bán')
  })

  test('a slug that breaks the rule, or that another product has, is refused at the slug field and nothing changes', async ({ page }) => {
    await signIn(page, '/admin/products/9')
    const before = await sql`select * from products order by id`
    for (const [slug, reason] of [
      ['Nuoc Suoi!', 'Đường dẫn chỉ gồm chữ thường a–z, số và dấu gạch ngang giữa chúng.'],
      ['dau-goi', 'Đường dẫn này đã có sản phẩm khác dùng.'],
    ]) {
      await field(page, 'Đường dẫn').fill(slug)
      await save(page).click()
      await expect(field(page, 'Đường dẫn')).toHaveAccessibleDescription(reason)
      await expect(field(page, 'Đường dẫn')).toBeFocused()
    }
    expect(await sql`select * from products order by id`).toEqual(before)
  })

  test('a new slug moves the product’s page, the old address is not found, and an earlier order still shows its line', async ({ page }) => {
    const order = await orderTwoBottles(page)
    await signIn(page, '/admin/products/9')
    await field(page, 'Đường dẫn').fill('nuoc-suoi')
    await field(page, 'Mô tả (không bắt buộc)').fill('Nước suối đóng chai, vị mát.')
    await save(page).click()
    await expect(saved(page)).toHaveText('Đã lưu.')

    await page.goto('/p/nuoc-suoi')
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Nước suối tinh khiết')
    await expect(page.getByRole('main')).toContainText('Nước suối đóng chai, vị mát.')
    expect((await page.goto('/p/nuoc-suoi-tinh-khiet'))?.status()).toBe(404)
    await page.goto(`/order/${order.code}`)
    await expect(page.getByRole('main')).toContainText('2 × Nước suối tinh khiết')
  })

  test('moving a product to first place puts it first in the store’s popular order', async ({ page }) => {
    await signIn(page, '/admin/products/24')
    await field(page, 'Thứ tự phổ biến').fill('1')
    await save(page).click()
    await expect(saved(page)).toHaveText('Đã lưu.')
    await page.goto('/admin/products')
    await expect(page.getByRole('main').getByRole('listitem').getByRole('link').first()).toHaveText('Nước mắm')
    await page.goto('/c/nhu-yeu-pham')
    await expect(page.getByRole('region', { name: 'Kết quả' }).getByRole('heading', { level: 3 }).first()).toHaveText('Nước mắm')
  })

  test('unsaved-product-notice R2: a refused save and typing during a slow save still ask, and a save that worked doesn’t', async ({ page }) => {
    const stay = async () => {
      await storeLink(page).click()
      await unsavedNotice(page).getByRole('button', { name: 'Ở lại' }).click()
      await expect(unsavedNotice(page)).toHaveCount(0)
    }
    await signIn(page, '/admin/products/9')
    await field(page, 'Tên sản phẩm').fill('Nước suối')
    await field(page, 'Đường dẫn').fill('')
    await save(page).click()
    await expect(field(page, 'Đường dẫn')).toHaveAccessibleDescription('Vui lòng nhập đường dẫn.')
    await stay()

    // Hold the save until more has been typed.
    let release = () => {}
    const typed = new Promise<void>((done) => (release = done))
    await page.route('**/admin/products/9', async (route) => {
      if (route.request().method() === 'POST') await typed
      await route.continue()
    })
    await field(page, 'Đường dẫn').fill('nuoc-suoi-tinh-khiet')
    await save(page).click()
    await expect(page.getByRole('button', { name: 'Đang lưu…' })).toBeVisible()
    await field(page, 'Thương hiệu (không bắt buộc)').fill('Thy')
    release()
    await expect(saved(page)).toHaveText('Đã lưu.')
    await stay()

    await save(page).click()
    await expect.poll(async () => (await sql`select brand from products where id = 9`)[0].brand).toBe('Thy')
    await expect(saved(page)).toHaveText('Đã lưu.')
    await storeLink(page).click()
    await expect(page).toHaveURL('/')
    expect((await sql`select name from products where id = 9`)[0].name).toBe('Nước suối')
  })

  test('R4: a save after the sign-in has ended goes to the sign-in page and leaves the product alone', async ({ page }) => {
    await signIn(page, '/admin/products/9')
    const before = await sql`select * from products where id = 9`
    await page.context().clearCookies({ name: 'thy-admin' })
    await field(page, 'Tên sản phẩm').fill('Đổi tên')
    await save(page).click()
    await expect(page).toHaveURL('/admin/sign-in')
    expect(await sql`select * from products where id = 9`).toEqual(before)
  })
})

test.describe('R4, R10, R11, R12, R13, R14, R19: packs', () => {
  const field = (page: Page, label: string) => page.getByLabel(label, { exact: true })
  const save = (page: Page) => page.getByRole('button', { name: 'Lưu' })
  const saved = (page: Page) => page.getByRole('main').getByRole('status').filter({ hasText: /Đã lưu|Không lưu/ })
  const packList = (page: Page) => page.getByRole('region', { name: 'Gói' })
  const packChoice = (page: Page, label: string) => page.getByRole('radio', { name: new RegExp(label) })
  const DEAL = 'Giá khuyến mãi (₫, không bắt buộc)'

  /** Changes one field of a pack's form and saves it. */
  async function savePackField(page: Page, packId: number, label: string, value: string) {
    await page.goto(`/admin/products/9/packs/${packId}`)
    await field(page, label).fill(value)
    await save(page).click()
    await expect(saved(page)).toHaveText('Đã lưu.')
  }

  test('adding a pack saves it last, stays on the page as its edit page, and the store offers it', async ({ page }) => {
    await signIn(page, '/admin/products/9')
    await packList(page).getByRole('link', { name: 'Thêm gói' }).click()
    await expect(page).toHaveURL('/admin/products/9/packs/new')
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Thêm gói')
    await field(page, 'Tên gói').fill('Chai 1,5 lít')
    await field(page, 'Kích cỡ').fill('1500')
    await page.getByRole('combobox', { name: 'Đơn vị' }).click()
    await page.getByRole('option', { name: 'Mililít (ml)' }).click()
    await field(page, 'Giá (₫)').fill('9.000')
    await field(page, 'Tồn kho').fill('20')
    await field(page, 'Mã SKU').fill('NS-1500')
    await save(page).click()
    await expect(saved(page)).toHaveText('Đã lưu.')
    const [pack] = await sql`select id, price, pack_size::float8 as size, stock, position from product_variants where sku = 'NS-1500'`
    expect(pack).toMatchObject({ price: 9000, size: 1500, stock: 20, position: 4 })
    await expect(page).toHaveURL(`/admin/products/9/packs/${pack.id}`)
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Chai 1,5 lít')

    // A second save changes the same pack rather than adding another.
    await field(page, 'Mã vạch (không bắt buộc)').fill('8930000000015')
    await save(page).click()
    await expect(saved(page)).toHaveText('Đã lưu.')
    expect((await sql`select count(*)::int as count from product_variants where product_id = 9`)[0].count).toBe(4)

    await page.goto('/p/nuoc-suoi-tinh-khiet')
    await expect(packChoice(page, 'Chai 1,5 lít')).toBeVisible()
  })

  test('a price, deal, stock, size or SKU that breaks the rules is refused at its field, with focus on it, and the pack is unchanged', async ({ page }) => {
    await signIn(page, '/admin/products/9/packs/11')
    const before = await sql`select * from product_variants order by id`
    for (const [label, value, reason] of [
      ['Giá (₫)', '0', 'Giá là số đồng nguyên lớn hơn 0.'],
      [DEAL, '5.000', 'Giá khuyến mãi phải thấp hơn giá.'],
      ['Tồn kho', '-1', 'Tồn kho là số nguyên từ 0 trở lên.'],
      ['Kích cỡ', '0', 'Kích cỡ là một số lớn hơn 0.'],
      ['Mã SKU', 'nuoc-suoi-tinh-khiet-loc-6-chai', 'Mã SKU này đã có gói khác dùng.'],
    ]) {
      const input = field(page, label)
      const was = await input.inputValue()
      await input.fill(value)
      await save(page).click()
      await expect(input).toHaveAccessibleDescription(reason)
      await expect(input).toBeFocused()
      await input.fill(was)
    }
    expect(await sql`select * from product_variants order by id`).toEqual(before)
  })

  test('moving Lốc 6 chai to the top keeps focus on its button, and the store’s tile shows and adds it', async ({ page }) => {
    await signIn(page, '/admin/products/9')
    const up = packList(page).getByRole('button', { name: 'Lên Lốc 6 chai' })
    await up.focus()
    await page.keyboard.press('Enter')
    await expect(packList(page).getByRole('listitem').getByRole('link')).toHaveText(['Lốc 6 chai', 'Chai 500 ml', 'Thùng 24 chai'])
    await expect(up).toBeFocused()
    await expect(up).toHaveAttribute('aria-disabled', 'true')
    // At the top, Lên changes nothing.
    await page.keyboard.press('Enter')
    await page.reload()
    await expect(packList(page).getByRole('listitem').getByRole('link')).toHaveText(['Lốc 6 chai', 'Chai 500 ml', 'Thùng 24 chai'])

    await page.goto('/c/nuoc-uong')
    const tile = page.getByRole('article').filter({ has: page.getByRole('heading', { name: 'Nước suối tinh khiết', exact: true }) })
    await expect(tile).toContainText('Lốc 6 chai')
    await tile.getByRole('button', { name: /^Thêm/ }).click()
    await expect.poll(async () => (await sql`select variant_id from cart_items where variant_id in (11, 12, 13)`).map((r) => r.variant_id)).toEqual([12])
  })

  test('a deal price shows in the store with the old price struck through, and puts the product on the deals page', async ({ page }) => {
    await updatePack('nuoc-suoi-tinh-khiet-thung-24-chai', { deal_price: null })
    const onDeals = (page: Page) => page.getByRole('heading', { level: 3, name: 'Nước suối tinh khiết', exact: true })
    await page.goto('/deals')
    await expect(page.getByRole('main').getByRole('heading', { level: 1 })).toBeVisible()
    await expect(onDeals(page)).toHaveCount(0)

    await signIn(page)
    await savePackField(page, 11, DEAL, '4.000')
    await page.goto('/p/nuoc-suoi-tinh-khiet')
    await expect(page.getByRole('main')).toContainText('4.000 ₫')
    await expect(page.getByRole('main').locator('s').first()).toHaveText('Giá cũ 5.000 ₫')
    await page.goto('/deals')
    await expect(onDeals(page)).toBeVisible()
  })

  test('stock 0 shows Hết hàng; stock 3 leaves a cart of 5 as it was, and checkout names the shortfall', async ({ page }) => {
    await cartFor(page.context(), [{ sku: BOTTLE, qty: 5 }])
    await signIn(page)
    await savePackField(page, 11, 'Tồn kho', '0')
    await page.goto('/p/nuoc-suoi-tinh-khiet')
    await expect(page.getByRole('main')).toContainText('Hết hàng')

    await savePackField(page, 11, 'Tồn kho', '3')
    await page.goto('/p/nuoc-suoi-tinh-khiet')
    await expect(page.getByRole('main')).toContainText('Sắp hết hàng')
    await page.goto('/cart')
    await expect(page.getByRole('main')).toContainText('Nước suối tinh khiết')
    expect((await sql`select qty from cart_items where variant_id = 11`).map((r) => r.qty)).toEqual([5])

    await page.goto('/checkout')
    await fillCheckout(page)
    await placeOrder(page)
    await expect(page.getByText('Nước suối tinh khiết – Chai 500 ml: chỉ còn 3')).toBeFocused()
    expect((await sql`select count(*)::int as count from orders`)[0].count).toBe(0)
    expect(await stockOf(BOTTLE)).toBe(3)
  })

  test('a pack not for sale leaves the store’s pack choice and stays listed as Ngừng bán; back on sale, it returns', async ({ page }) => {
    const forSale = page.getByRole('checkbox', { name: 'Đang bán trong cửa hàng' })
    await signIn(page, '/admin/products/9/packs/13')
    await forSale.uncheck()
    await save(page).click()
    await expect(saved(page)).toHaveText('Đã lưu.')
    await page.goto('/p/nuoc-suoi-tinh-khiet')
    await expect(packChoice(page, 'Chai 500 ml')).toBeVisible()
    await expect(packChoice(page, 'Thùng 24 chai')).toHaveCount(0)

    await page.goto('/admin/products/9')
    await expect(packList(page).getByRole('listitem').filter({ hasText: 'Thùng 24 chai' })).toContainText('Ngừng bán')
    await packList(page).getByRole('link', { name: 'Thùng 24 chai' }).click()
    await forSale.check()
    await save(page).click()
    await expect(saved(page)).toHaveText('Đã lưu.')
    await page.goto('/p/nuoc-suoi-tinh-khiet')
    await expect(packChoice(page, 'Thùng 24 chai')).toBeVisible()
  })

  test('R4: a pack save after the sign-in has ended goes to the sign-in page and leaves the pack alone', async ({ page }) => {
    await signIn(page, '/admin/products/9/packs/11')
    const before = await sql`select * from product_variants where id = 11`
    await page.context().clearCookies({ name: 'thy-admin' })
    await field(page, 'Tồn kho').fill('0')
    await save(page).click()
    await expect(page).toHaveURL('/admin/sign-in')
    expect(await sql`select * from product_variants where id = 11`).toEqual(before)
  })
})

test.describe('R21, R23, R24, R33, R35: categories', () => {
  const field = (page: Page, label: string) => page.getByLabel(label, { exact: true })
  const save = (page: Page) => page.getByRole('button', { name: 'Lưu' })
  const saved = (page: Page) => page.getByRole('main').getByRole('status').filter({ hasText: /Đã lưu|Không lưu/ })
  const storeCategory = (page: Page, name: string) => page.getByRole('main').getByRole('region', { name })
  const chips = (page: Page) => page.getByRole('toolbar', { name: 'Loại sản phẩm' })

  /** Adds a store category, or a subcategory under the store category with this slug, through its form. */
  async function addCategory(page: Page, name: string, parent?: string) {
    await page.goto(parent ? `/admin/categories/new?parent=${parent}` : '/admin/categories/new')
    await field(page, 'Tên danh mục').fill(name)
    await save(page).click()
    await expect(saved(page)).toHaveText('Đã lưu.')
  }

  test('a subcategory added, renamed and moved to the top shows first in the store with its new name; a taken slug is refused', async ({ page }) => {
    await signIn(page)
    await addCategory(page, 'Cà phê', 'nuoc-uong')
    await expect(page).toHaveURL(/\/admin\/categories\/\d+$/)
    await field(page, 'Tên danh mục').fill('Cà phê & ca cao')
    await save(page).click()
    await expect(saved(page)).toHaveText('Đã lưu.')
    // A saved category's slug no longer follows its name.
    await expect(field(page, 'Đường dẫn')).toHaveValue('ca-phe')

    const before = await sql`select * from categories order by id`
    await field(page, 'Đường dẫn').fill('tra')
    await save(page).click()
    await expect(field(page, 'Đường dẫn')).toHaveAccessibleDescription('Đường dẫn này đã có danh mục khác dùng.')
    await expect(field(page, 'Đường dẫn')).toBeFocused()
    expect(await sql`select * from categories order by id`).toEqual(before)

    await page.goto('/admin/categories')
    const drinks = storeCategory(page, 'Nước uống')
    for (let i = 0; i < 4; i++) {
      await drinks.getByRole('button', { name: 'Lên Cà phê & ca cao' }).click()
      await expect(drinks.getByRole('listitem').nth(3 - i)).toContainText('Cà phê & ca cao')
    }
    // The store shows a subcategory once it has a product for sale (three-product-store R5).
    await page.goto('/c/nuoc-uong')
    await expect(chips(page)).not.toContainText('Cà phê & ca cao')
    await sql`update products set category_id = (select id from categories where slug = 'ca-phe') where slug = 'soda-chanh'`
    await page.goto('/c/nuoc-uong')
    await expect(chips(page).getByRole('button').first()).toHaveText(/Cà phê & ca cao/)
  })

  test('a store category’s new slug moves its page, and the old address is not found', async ({ page }) => {
    await signIn(page, '/admin/categories/2')
    await field(page, 'Đường dẫn').fill('do-uong')
    await save(page).click()
    await expect(saved(page)).toHaveText('Đã lưu.')
    expect((await page.goto('/c/nuoc-uong'))?.status()).toBe(404)
    await page.goto('/c/do-uong')
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Nước uống')
  })

  test('deleting asks first: a subcategory with products can’t be deleted, Hủy and Esc change nothing, and Xóa removes an empty one', async ({ page }) => {
    await sql`insert into categories (parent_id, name, slug, position) values (2, 'Cà phê', 'ca-phe', 5)`
    await signIn(page, '/admin/categories')
    const drinks = storeCategory(page, 'Nước uống')
    await expect(drinks.getByRole('listitem').filter({ hasText: 'Nước suối' })).toContainText('Chuyển 2 sản phẩm sang danh mục con khác trước khi xóa.')
    await expect(drinks.getByRole('listitem').filter({ hasText: 'Nước suối' }).getByRole('button', { name: /^Xóa/ })).toHaveCount(0)

    const remove = drinks.getByRole('button', { name: 'Xóa Cà phê' })
    const dialog = page.getByRole('alertdialog', { name: 'Xóa Cà phê?' })
    await remove.click()
    await expect(dialog.getByRole('button', { name: 'Hủy' })).toBeFocused()
    await dialog.getByRole('button', { name: 'Hủy' }).click()
    await expect(dialog).toHaveCount(0)
    await expect(remove).toBeFocused()
    await remove.press('Enter')
    await expect(dialog).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(remove).toBeFocused()
    expect((await sql`select count(*)::int as n from categories where slug = 'ca-phe'`)[0].n).toBe(1)

    await remove.click()
    await dialog.getByRole('button', { name: 'Xóa' }).click()
    await expect(page.getByRole('main').getByRole('status').first()).toHaveText('Đã xóa Cà phê.')
    await expect(page.getByRole('heading', { level: 1 })).toBeFocused()
    await expect(drinks.getByRole('listitem')).toHaveCount(4)
    expect((await sql`select count(*)::int as n from categories where slug = 'ca-phe'`)[0].n).toBe(0)
    await page.goto('/c/nuoc-uong')
    await expect(chips(page)).not.toContainText('Cà phê')
  })

  test('a new store category says it has no subcategories, then shows in the store with the neutral color and generic icon', async ({ page }) => {
    await signIn(page)
    await addCategory(page, 'Đồ đông lạnh')
    await page.goto('/admin/categories')
    await expect(storeCategory(page, 'Đồ đông lạnh')).toContainText('Chưa có danh mục con.')
    await expect(storeCategory(page, 'Đồ đông lạnh').getByRole('button', { name: 'Xóa Đồ đông lạnh' })).toBeVisible()

    await addCategory(page, 'Kem', 'do-dong-lanh')
    await page.goto('/admin/products/new')
    await field(page, 'Tên sản phẩm').fill('Kem dừa')
    await page.getByRole('combobox', { name: 'Danh mục con' }).click()
    await page.getByRole('option', { name: 'Kem', exact: true }).click()
    await save(page).click()
    await expect(saved(page)).toHaveText('Đã lưu.')
    await page.getByRole('region', { name: 'Gói' }).getByRole('link', { name: 'Thêm gói' }).click()
    await field(page, 'Tên gói').fill('Hộp 450 ml')
    await field(page, 'Kích cỡ').fill('450')
    await page.getByRole('combobox', { name: 'Đơn vị' }).click()
    await page.getByRole('option', { name: 'Mililít (ml)' }).click()
    await field(page, 'Giá (₫)').fill('45.000')
    await field(page, 'Tồn kho').fill('10')
    await field(page, 'Mã SKU').fill('KEM-DUA-450')
    await save(page).click()
    await expect(saved(page)).toHaveText('Đã lưu.')

    await page.goto('/c/do-dong-lanh')
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Đồ đông lạnh')
    const placeholder = page.getByRole('article').filter({ hasText: 'Kem dừa' }).locator('[aria-hidden="true"]').first()
    await expect(placeholder).toHaveClass(/bg-mist/)
    await expect(placeholder.locator('svg')).toHaveClass(/lucide-package/)
  })
})

test('R35: from the keyboard alone, sign in, filter and open an order, back out of cancelling it, edit a pack, move a pack and delete an empty subcategory', async ({ page }) => {
  test.setTimeout(60_000)
  await seedOrder()
  await sql`insert into categories (parent_id, name, slug, position) values (2, 'Cà phê', 'ca-phe', 5)`
  const main = page.getByRole('main')
  const nav = page.getByRole('navigation', { name: 'Quản lý' })
  /** Tabs to a control, checking a focus ring at every stop on the way, and presses Enter on it. */
  const press = async (target: Locator) => {
    await tabTo(page, target)
    await page.keyboard.press('Enter')
  }

  await page.goto('/admin/sign-in')
  await tabTo(page, page.getByLabel('Mật khẩu', { exact: true }))
  await page.keyboard.type(TEST_ADMIN_PASSWORD)
  await page.keyboard.press('Enter')
  await expect(page).toHaveURL('/admin')

  await press(main.getByRole('link', { name: 'Tất cả' }))
  await expect(page).toHaveURL('/admin/orders?status=all')
  await press(main.getByRole('link', { name: ORDER.number }))
  await expect(page).toHaveURL(`/admin/orders/${ORDER.number}`)
  const cancel = main.getByRole('button', { name: 'Hủy đơn' })
  await press(cancel)
  await expect(page.getByRole('alertdialog')).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(page.getByRole('alertdialog')).toHaveCount(0)
  await expect(cancel).toBeFocused()

  await press(nav.getByRole('link', { name: 'Sản phẩm' }))
  await expect(page).toHaveURL('/admin/products')
  await press(main.getByRole('link', { name: 'Nước suối tinh khiết', exact: true }))
  await expect(page).toHaveURL('/admin/products/9')
  await press(main.getByRole('link', { name: 'Lốc 6 chai' }))
  await expect(page).toHaveURL('/admin/products/9/packs/12')
  await tabTo(page, page.getByLabel('Tồn kho', { exact: true }))
  await page.keyboard.press('ControlOrMeta+a')
  await page.keyboard.type('50')
  await page.keyboard.press('Enter')
  await expect(main.getByRole('status').filter({ hasText: 'Đã lưu.' })).toBeVisible()
  expect((await sql`select stock from product_variants where id = 12`)[0].stock).toBe(50)

  await press(main.getByRole('link', { name: 'Nước suối tinh khiết' }))
  await expect(page).toHaveURL('/admin/products/9')
  const down = main.getByRole('button', { name: 'Xuống Chai 500 ml' })
  await press(down)
  await expect(main.getByRole('region', { name: 'Gói' }).getByRole('listitem').getByRole('link')).toHaveText(['Lốc 6 chai', 'Chai 500 ml', 'Thùng 24 chai'])
  await expect(down).toBeFocused()

  await press(nav.getByRole('link', { name: 'Danh mục' }))
  await expect(page).toHaveURL('/admin/categories')
  await press(main.getByRole('button', { name: 'Xóa Cà phê' }))
  const dialog = page.getByRole('alertdialog', { name: 'Xóa Cà phê?' })
  await expect(dialog.getByRole('button', { name: 'Hủy' })).toBeFocused()
  await page.keyboard.press('Tab')
  await expect(dialog.getByRole('button', { name: 'Xóa' })).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(main.getByRole('status').first()).toHaveText('Đã xóa Cà phê.')
  await expect(page.getByRole('heading', { level: 1 })).toBeFocused()
  expect((await sql`select count(*)::int as n from categories where slug = 'ca-phe'`)[0].n).toBe(0)
  expect((await sql`select status from orders where code = ${ORDER.code}`)[0].status).toBe('new')
})

test.describe('admin-image-feature: product photos', () => {
  const NAME = 'Nước suối tinh khiết'
  const save = (page: Page) => page.getByRole('button', { name: 'Lưu' }).click()
  const saveMessage = (page: Page) => page.getByRole('main').getByRole('status').filter({ hasText: /Đã lưu|Không lưu/ })
  const note = (page: Page) => photoSection(page).getByRole('status')
  const preview = (page: Page) => photoSection(page).getByRole('img')
  const placeholder = (scope: Locator) => scope.locator('[aria-hidden="true"].bg-tint-drinks').first()
  const setPhotoStore = (mode: 'ok' | 'down') => fetch(`http://localhost:${PHOTO_PORT}/?mode=${mode}`)
  const savedImage = async () => (await sql<{ image_url: string | null }[]>`select image_url from products where id = 9`)[0].image_url

  const RED = '#ff0000'
  const GREEN = '#00ff00'
  const BLUE = '#0000ff'
  const plain = (color: string, width = 400, height = 400) => sharp({ create: { width, height, channels: 3, background: color } })
  const jpeg = (color: string) => plain(color).jpeg().toBuffer()

  /** The strongest color of an image as the browser draws it, at points given as shares of its width and height. */
  async function colors(image: Locator, points: [number, number][]) {
    await expect(image).toBeVisible()
    return image.evaluate(async (img: HTMLImageElement, at) => {
      await img.decode()
      const canvas = document.createElement('canvas')
      canvas.width = img.naturalWidth
      canvas.height = img.naturalHeight
      const context = canvas.getContext('2d')
      context?.drawImage(img, 0, 0)
      return at.map(([x, y]) => {
        const rgb = [...(context?.getImageData(Math.floor(x * canvas.width), Math.floor(y * canvas.height), 1, 1).data ?? [])].slice(0, 3)
        return ['red', 'green', 'blue'][rgb.indexOf(Math.max(...rgb))]
      })
    }, points)
  }

  /** Chooses a photo, saves it and gives back the address it was stored at. */
  async function savePhoto(page: Page, photo: Buffer) {
    await choosePhoto(page, photo)
    await expect(note(page)).toHaveText('Ảnh mới, chưa lưu.')
    await save(page)
    await expect(saveMessage(page)).toHaveText('Đã lưu.')
    await expect(note(page)).toHaveText('')
    return savedImage()
  }

  test.beforeEach(async ({ page }) => {
    await setPhotoStore('ok')
    await servePhotos(page)
  })

  test('R3, R4, R6, R10: a photo added, replaced and removed changes in the store only once saved, and then everywhere', async ({ page }) => {
    await cartFor(page.context(), [{ sku: BOTTLE, qty: 1 }])
    await signIn(page, '/admin/products/9')
    const shopper = await page.context().newPage()

    /** Loads each place the store shows the product's image, and checks it has this photo, or the placeholder. */
    async function expectInStore(address: string | null) {
      const check = async (scope: Locator) => {
        if (address) await expect(scope.getByRole('img', { name: NAME }).first()).toHaveAttribute('src', address)
        else {
          await expect(placeholder(scope)).toBeVisible()
          await expect(scope.getByRole('img', { name: NAME })).toHaveCount(0)
        }
      }
      const tile = shopper.getByRole('article').filter({ has: shopper.getByRole('heading', { name: NAME, exact: true }) })
      await shopper.goto('/')
      await check(tile)
      await check(shopper.getByRole('complementary', { name: 'Giỏ hàng' }).getByRole('listitem').first())
      await shopper.getByRole('button', { name: 'Mở giỏ hàng, 1 món' }).first().click()
      await check(shopper.getByRole('dialog', { name: 'Giỏ hàng' }).getByRole('listitem').first())
      await shopper.goto('/p/nuoc-khoang-thien-nhien')
      await check(tile)
      await shopper.goto('/p/nuoc-suoi-tinh-khiet')
      await check(shopper.getByRole('main'))
      await shopper.goto('/cart')
      await check(shopper.getByRole('main').getByRole('listitem').first())
    }

    // Red, green and blue side by side: only the green middle is left once it's cropped.
    const side = await plain(RED, 400, 600).png().toBuffer()
    const landscape = await plain(GREEN, 1400, 600)
      .composite([
        { input: side, left: 0, top: 0 },
        { input: await plain(BLUE, 400, 600).png().toBuffer(), left: 1000, top: 0 },
      ])
      .jpeg()
      .toBuffer()
    await choosePhoto(page, landscape)
    await expect(note(page)).toHaveText('Ảnh mới, chưa lưu.')
    expect(await colors(preview(page), [[0.03, 0.5], [0.5, 0.5], [0.97, 0.5]])).toEqual(['green', 'green', 'green'])
    await expectInStore(null)
    const first = await savePhoto(page, landscape)
    await expectInStore(first)

    const second = await savePhoto(page, await jpeg(RED))
    expect(second).not.toBe(first)
    await expectInStore(second)

    await photoSection(page).getByRole('button', { name: 'Xóa ảnh' }).click()
    await expect(note(page)).toHaveText('Ảnh sẽ bị xóa khi lưu.')
    await expect(placeholder(photoSection(page))).toBeVisible()
    await expectInStore(second)
    await save(page)
    await expect(saveMessage(page)).toHaveText('Đã lưu.')
    await expect(note(page)).toHaveText('')
    await expectInStore(null)
  })

  test('R5: a PDF, an 11 MB photo and a text file named .jpg are refused with their own message, until a PNG is chosen', async ({ page }) => {
    await signIn(page, '/admin/products/9')
    for (const [file, type, message] of [
      [Buffer.from('%PDF-1.7'), 'application/pdf', 'Chỉ nhận ảnh JPEG, PNG hoặc WebP.'],
      [Buffer.alloc(11 * 1024 * 1024), 'image/jpeg', 'Ảnh lớn hơn 10 MB. Vui lòng chọn ảnh nhỏ hơn.'],
      [Buffer.from('không phải ảnh'), 'image/jpeg', 'Không đọc được ảnh này. Vui lòng chọn ảnh khác.'],
    ] as const) {
      await choosePhoto(page, file, 'tep', type)
      await expect(note(page)).toHaveText(message)
      await expect(placeholder(photoSection(page))).toBeVisible()
    }
    await choosePhoto(page, await plain(GREEN).png().toBuffer(), 'anh.png', 'image/png')
    await expect(note(page)).toHaveText('Ảnh mới, chưa lưu.')
    expect(await colors(preview(page), [[0.5, 0.5]])).toEqual(['green'])
  })

  test('R6: a new product and its photo are added by one save and are still there after a reload', async ({ page }) => {
    await signIn(page, '/admin/products/new')
    await page.getByLabel('Tên sản phẩm', { exact: true }).fill('Trà ô long')
    await page.getByRole('combobox', { name: 'Danh mục con' }).click()
    await page.getByRole('option', { name: 'Trà', exact: true }).click()
    await choosePhoto(page, await jpeg(GREEN))
    await expect(note(page)).toHaveText('Ảnh mới, chưa lưu.')
    await save(page)
    await expect(saveMessage(page)).toHaveText('Đã lưu.')
    await page.reload()
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Trà ô long')
    expect(await colors(preview(page), [[0.5, 0.5]])).toEqual(['green'])
  })

  test('R7, R8: when the photo can’t be stored nothing is saved and it stays in the form, and a later save keeps it', async ({ page }) => {
    const before = await sql`select * from products order by id`
    await signIn(page, '/admin/products/9')
    const name = page.getByLabel('Tên sản phẩm', { exact: true })
    await choosePhoto(page, await jpeg(GREEN))
    await expect(note(page)).toHaveText('Ảnh mới, chưa lưu.')
    await name.fill('')
    await save(page)
    await expect(name).toHaveAccessibleDescription('Vui lòng nhập tên sản phẩm.')
    await expect(note(page)).toHaveText('Ảnh mới, chưa lưu.')

    await name.fill('Nước suối mới')
    await setPhotoStore('down')
    await save(page)
    await expect(saveMessage(page)).toHaveText('Không lưu được. Vui lòng thử lại.')
    await expect(note(page)).toHaveText('Ảnh mới, chưa lưu.')
    expect(await colors(preview(page), [[0.5, 0.5]])).toEqual(['green'])
    expect(await sql`select * from products order by id`).toEqual(before)

    await setPhotoStore('ok')
    await save(page)
    await expect(saveMessage(page)).toHaveText('Đã lưu.')
    const address = await savedImage()
    expect(address).toMatch(/^\/photos\/products\/[0-9a-f]{64}\.webp$/)
    expect((await sql`select name from products where id = 9`)[0].name).toBe('Nước suối mới')

    await page.getByLabel('Mô tả (không bắt buộc)', { exact: true }).fill('Mô tả mới.')
    await save(page)
    await expect.poll(async () => (await sql`select description from products where id = 9`)[0].description).toBe('Mô tả mới.')
    expect(await savedImage()).toBe(address)
  })

  test('R9: sent straight to the server, a photo is refused when signed out, and a PDF or an 11 MB file when signed in', async ({ page, request }) => {
    await signIn(page, '/admin/products/9')
    const sent = page.waitForRequest((r) => r.method() === 'POST' && Boolean(r.headers()['next-action']))
    await save(page)
    const action = (await sent).headers()['next-action']
    await expect(saveMessage(page)).toHaveText('Đã lưu.')

    const form = { name: 'Gửi thẳng', slug: 'gui-thang', subcategory: 'nuoc-suoi', description: '', origin: '', storage: '', brand: '', place: '9' }
    /** Sends the save the form would send, with this file as its photo. */
    const send = (from: typeof request, buffer: Buffer) => {
      const multipart = new FormData()
      // The file has to come before the fields that mention it.
      multipart.append('1', new File([new Uint8Array(buffer)], 'blob', { type: 'image/jpeg' }))
      multipart.append('0', JSON.stringify([9, form, '$B1']))
      return from.post('/admin/products/9', { headers: { 'next-action': action, accept: 'text/x-component' }, multipart, maxRedirects: 0 })
    }
    const before = await sql`select * from products order by id`
    const photo = await jpeg(GREEN)
    await send(request, photo)
    for (const file of [Buffer.from('%PDF-1.7'), Buffer.alloc(11 * 1024 * 1024)]) expect((await send(page.request, file)).ok()).toBe(false)
    expect(await sql`select * from products order by id`).toEqual(before)

    // The same request with a real photo and a sign-in is saved, so the refusals above weren't for its shape.
    expect((await send(page.request, photo)).ok()).toBe(true)
    expect(await savedImage()).toMatch(/^\/photos\/products\//)
  })

  test('R11: a photo stored sideways with a rotation mark is upright in the preview and in the store', async ({ page }) => {
    // Upright, it's red above blue. Its pixels are stored a quarter turn to the left, with the mark that turns them back.
    const upright = await plain(RED).composite([{ input: await plain(BLUE, 400, 200).png().toBuffer(), left: 0, top: 200 }]).png().toBuffer()
    const sideways = await sharp(upright).rotate(-90).jpeg().withMetadata({ orientation: 6 }).toBuffer()
    const corners: [number, number][] = [[0.1, 0.1], [0.9, 0.1], [0.1, 0.9], [0.9, 0.9]]
    await signIn(page, '/admin/products/9')
    await choosePhoto(page, sideways)
    await expect(note(page)).toHaveText('Ảnh mới, chưa lưu.')
    expect(await colors(preview(page), corners)).toEqual(['red', 'red', 'blue', 'blue'])
    await savePhoto(page, sideways)
    await page.goto('/p/nuoc-suoi-tinh-khiet')
    expect(await colors(page.getByRole('main').getByRole('img', { name: NAME }), corners)).toEqual(['red', 'red', 'blue', 'blue'])
  })

  test('R12: a large detailed photo with a location reaches shoppers sharp enough, at 300 KB or less, without the location', async ({ page }) => {
    const large = await sharp({ create: { width: 3000, height: 2400, channels: 3, background: GREEN, noise: { type: 'gaussian', mean: 128, sigma: 30 } } })
      .jpeg({ quality: 95 })
      .withExif({ IFD3: { GPSLatitudeRef: 'N', GPSLatitude: '10/1 46/1 0/1' } })
      .toBuffer()
    expect(large.length).toBeGreaterThan(5 * 1024 * 1024)
    expect(large.length).toBeLessThan(10 * 1024 * 1024)
    await signIn(page, '/admin/products/9')
    const address = await savePhoto(page, large)
    await page.setViewportSize({ width: 1280, height: 800 })
    const response = page.waitForResponse((r) => r.url().endsWith(String(address)))
    await page.goto('/p/nuoc-suoi-tinh-khiet')
    const received = await (await response).body()
    expect(received.length).toBeLessThanOrEqual(300_000)
    const { width, exif } = await sharp(received).metadata()
    expect(exif).toBeUndefined()
    const area = await page.getByRole('main').getByRole('img', { name: NAME }).boundingBox()
    expect(width).toBeGreaterThanOrEqual(area?.width ?? Infinity)
  })

  test('R13: hiding and showing the product, or closing and reopening the store, keeps the photo, and a closed store takes a new one', async ({ page }) => {
    await signIn(page, '/admin/products/9')
    const first = await savePhoto(page, await jpeg(GREEN))
    await page.getByRole('button', { name: 'Ẩn sản phẩm' }).click()
    await page.getByRole('button', { name: 'Hiện lại sản phẩm' }).click()
    await expect(page.getByRole('button', { name: 'Ẩn sản phẩm' })).toBeVisible()
    await page.getByRole('button', { name: 'Đóng cửa hàng để cập nhật' }).click()
    await expect(page.getByRole('button', { name: 'Mở lại cửa hàng' })).toBeVisible()
    expect(await savedImage()).toBe(first)

    const second = await savePhoto(page, await jpeg(RED))
    const shopper = await page.context().newPage()
    await shopper.goto('/p/nuoc-suoi-tinh-khiet')
    await expect(shopper.getByRole('main').getByRole('img', { name: NAME })).toHaveAttribute('src', String(second))
    await page.getByRole('button', { name: 'Mở lại cửa hàng' }).click()
    await expect(page.getByRole('button', { name: 'Đóng cửa hàng để cập nhật' })).toBeVisible()
    expect(await savedImage()).toBe(second)
  })

  test('R14, R15: from the keyboard alone a photo is chosen, replaced and removed, focus stays in the section, and a saved photo passes axe at both widths', async ({ page }) => {
    await signIn(page, '/admin/products/9')
    const button = (name: string) => photoSection(page).getByRole('button', { name })
    /** Presses Enter on the focused control and hands this photo to the file picker it opens. */
    const pick = async (color: string) => {
      const opened = page.waitForEvent('filechooser')
      await page.keyboard.press('Enter')
      await (await opened).setFiles({ name: 'anh.jpg', mimeType: 'image/jpeg', buffer: await jpeg(color) })
    }
    await tabTo(page, button('Chọn ảnh'))
    await pick(GREEN)
    await expect(note(page)).toHaveText('Ảnh mới, chưa lưu.')
    await expect(button('Đổi ảnh')).toBeFocused()
    const first = await preview(page).getAttribute('src')
    await pick(RED)
    await expect(preview(page)).not.toHaveAttribute('src', String(first))
    expect(await colors(preview(page), [[0.5, 0.5]])).toEqual(['red'])
    await expect(button('Đổi ảnh')).toBeFocused()
    await tabTo(page, page.getByRole('button', { name: 'Lưu' }))
    await page.keyboard.press('Enter')
    await expect(saveMessage(page)).toHaveText('Đã lưu.')

    await page.reload()
    await expect(preview(page)).toBeVisible()
    await expectAccessibleAtBothWidths(page, ADMIN_SIZES)
    await tabTo(page, button('Đổi ảnh'))
    await page.keyboard.press('Tab')
    await expect(button('Xóa ảnh')).toBeFocused()
    await page.keyboard.press('Enter')
    await expect(note(page)).toHaveText('Ảnh sẽ bị xóa khi lưu.')
    await expect(button('Chọn ảnh')).toBeFocused()
    await expect(button('Xóa ảnh')).toHaveCount(0)
  })

  test('R16: a saved photo that answers 404 shows the placeholder, and a new one can be chosen and saved', async ({ page }) => {
    await updateProduct('nuoc-suoi-tinh-khiet', { image_url: '/photos/khong-co.png' })
    await signIn(page, '/admin/products/9')
    await expect(placeholder(photoSection(page))).toBeVisible()
    await expect(photoSection(page).getByRole('button')).toHaveText(['Đổi ảnh', 'Xóa ảnh'])
    await savePhoto(page, await jpeg(GREEN))
    await page.reload()
    expect(await colors(preview(page), [[0.5, 0.5]])).toEqual(['green'])
  })
})

test.describe('limit-sign-in-guesses: too many wrong passwords from one IP', () => {
  const IP = '203.0.113.5'
  const BLOCKED = 'Bạn đã nhập sai quá nhiều lần. Vui lòng thử lại sau 10 phút.'
  const password = (page: Page) => page.getByLabel('Mật khẩu', { exact: true })
  const message = (page: Page) => page.locator('#password-error')
  /** Sends the page's requests as if from this IP. Only possible off Vercel, which sets the header itself. */
  const from = (page: Page, ip: string) => page.setExtraHTTPHeaders({ 'x-forwarded-for': ip })
  const isSignedIn = async (page: Page) => (await page.context().cookies()).some((c) => c.name === 'thy-admin')

  /** Uses up the 5 tries, leaving the sign-in page open. */
  async function useUpTries(page: Page) {
    await page.goto('/admin/sign-in')
    for (let i = 1; i <= 5; i++) {
      await password(page).fill(`sai-${i}`)
      await password(page).press('Enter')
      await expect(password(page)).toHaveValue('')
      await expect(message(page)).toHaveText('Sai mật khẩu.')
    }
  }

  test('R1, R4, R6: the 6th try is refused even with the right password, and the page says to wait', async ({ page }) => {
    await from(page, IP)
    await useUpTries(page)
    await password(page).fill(TEST_ADMIN_PASSWORD)
    await password(page).press('Enter')
    await expect(message(page)).toHaveText(BLOCKED)
    await expect(message(page)).toHaveRole('status')
    await expect(password(page)).toHaveValue(TEST_ADMIN_PASSWORD)
    await expect(password(page)).toBeFocused()
    await expect(password(page)).not.toHaveAttribute('aria-invalid')
    expect(await isSignedIn(page)).toBe(false)
    await expectAccessibleAtBothWidths(page, ADMIN_SIZES)

    await sql`update sign_in_tries set started_at = started_at - interval '10 minutes' where ip = ${IP}`
    await password(page).press('Enter')
    await expect(page).toHaveURL('/admin')
  })

  test('R3: the store, a browser already signed in and other IPs still work', async ({ page, browser }) => {
    const signedIn = await browser.newPage()
    await from(signedIn, IP)
    await signIn(signedIn)
    await from(page, IP)
    await useUpTries(page)

    await signedIn.goto('/admin/orders')
    await expect(signedIn).toHaveURL('/admin/orders')
    await signedIn.close()

    await page.goto('/p/nuoc-suoi-tinh-khiet')
    await page.getByRole('main').getByRole('button', { name: 'Thêm vào giỏ' }).first().click()
    await expect.poll(async () => (await sql`select 1 from cart_items`).length).toBe(1)

    await from(page, '203.0.113.6')
    await signIn(page)
  })

  test('R2: the right password sent to another page’s address doesn’t sign in', async ({ page }) => {
    await from(page, IP)
    await page.goto('/admin/sign-in')
    const sent = page.waitForRequest((request) => 'next-action' in request.headers())
    await password(page).fill('sai-roi')
    await password(page).press('Enter')
    const action = (await sent).headers()['next-action']
    await expect(message(page)).toHaveText('Sai mật khẩu.')

    const send = (path: string) =>
      page.request.post(path, {
        headers: { 'next-action': action, 'content-type': 'text/plain;charset=UTF-8', origin: 'http://localhost:5173', 'x-forwarded-for': IP },
        data: JSON.stringify([TEST_ADMIN_PASSWORD, '/admin']),
        maxRedirects: 0,
      })
    await send('/')
    expect(await isSignedIn(page)).toBe(false)
    // The same request to the sign-in page does sign in, so it was the address that stopped it.
    await send('/admin/sign-in')
    expect(await isSignedIn(page)).toBe(true)
  })
})
