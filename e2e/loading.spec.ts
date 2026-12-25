import net from 'node:net'
import { expect, test, type APIRequestContext, type Page } from '@playwright/test'
import postgres from 'postgres'
import { TEST_DATABASE_URL } from '../db/db.mjs'
import { expectAccessibleAtBothWidths } from './accessible'
import { ADMIN_SIZES, signIn } from './admin'
import { cartFor, sql } from './db'
import { CONTROL_PORT, PROXY_PORT } from './db-proxy.mjs'
import { tabTo } from './keyboard'

// These tests make the store's database slow, unreachable or silent through e2e/db-proxy.mjs, so they run alone, after
// every other test (the `database` project).

type Mode = 'ok' | 'down' | 'drop' | 'hold'

async function database(mode: Mode, delay = 0) {
  await fetch(`http://localhost:${CONTROL_PORT}/?mode=${mode}&delay=${delay}`)
}

/**
 * Loads pages until the store holds open, ready connections, then sets the delay. A new connection takes several
 * round trips to sign in, and each would wait the delay, so without this a slow page would take far longer than asked.
 */
async function slowDatabase(request: APIRequestContext, delay: number) {
  await database('ok')
  for (let i = 0; i < 3; i++) await request.get('/')
  await database('ok', delay)
}

test.afterEach(() => database('ok'))

/** Turns the database back on and waits until the store reads it again, as a shopper would before pressing Thử lại. */
async function databaseBack(request: APIRequestContext, path: string) {
  await database('ok')
  await expect.poll(async () => (await request.get(path)).status()).toBe(200)
}

const ERROR = 'Không tải được trang. Vui lòng thử lại.'
const skeleton = (page: Page) => page.locator('[aria-busy="true"]')
const noindex = (page: Page) => page.locator('head meta[name="robots"][content="noindex"]')

/** Opens a connection to the store's database port and says whether it connected or why it failed. */
function connectToDatabase() {
  return new Promise<string>((resolve) => {
    const socket = net.connect(PROXY_PORT, 'localhost')
    socket.once('connect', () => {
      socket.destroy()
      resolve('connected')
    })
    socket.once('error', (error: NodeJS.ErrnoException) => resolve(error.code ?? error.message))
  })
}

test.describe('R15: a database that refuses connections', () => {
  // A connection that is accepted and then closed, rather than refused, makes the store retry for up to 30 s, so a
  // page would show its skeleton with a 200 instead of failing at once (bug 12).
  test('while the database is down every connection to it is refused, and once it is back one can sign in and read', async () => {
    await database('down')
    const attempts: string[] = []
    for (let i = 0; i < 20; i++) attempts.push(await connectToDatabase())
    expect(attempts).toEqual(Array(20).fill('ECONNREFUSED'))

    await database('ok')
    const throughProxy = postgres(TEST_DATABASE_URL.replace(':5433/', `:${PROXY_PORT}/`), { max: 1, onnotice: false })
    const rows = await throughProxy`select 1 as one`
    await throughProxy.end()
    expect(rows).toEqual([{ one: 1 }])
  })

  for (const [path, heading] of [
    ['/', 'Giao hàng trong 2 giờ'],
    ['/c/nuoc-uong', 'Nước uống'],
    ['/p/nuoc-suoi-tinh-khiet', 'Nước suối tinh khiết'],
  ]) {
    test(`${path} answers with a server error and the error page, and Thử lại loads it once the database is back`, async ({ page, request }) => {
      await database('down')
      const response = await page.goto(path)
      expect(response?.status()).toBeGreaterThanOrEqual(500)
      await expect(page.getByRole('heading', { level: 1 })).toHaveText(ERROR)
      await expect(page.getByRole('banner')).toContainText('Cửa hàng của Thy')
      await expect(page.getByRole('contentinfo')).toContainText('Cửa hàng của Thy')
      await expect(noindex(page).first()).toBeAttached()

      await databaseBack(request, path)
      await page.getByRole('button', { name: 'Thử lại' }).click()
      await expect(page.getByRole('heading', { level: 1 })).toHaveText(heading)
    })
  }

  test('the error page fits both widths, passes axe, and Thử lại works from the keyboard', async ({ page, request }) => {
    await database('down')
    await page.goto('/')
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(ERROR)
    await expectAccessibleAtBothWidths(page)

    await databaseBack(request, '/')
    await tabTo(page, page.getByRole('button', { name: 'Thử lại' }))
    await page.keyboard.press('Enter')
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Giao hàng trong 2 giờ')
  })
})

test('R15, R33: a database that answers after 2 s and then drops shows the skeleton, then the error page, with a 200', async ({ page, request }) => {
  await slowDatabase(request, 2000)
  await database('drop', 2000)
  const response = await page.goto('/', { waitUntil: 'commit' })
  await expect(skeleton(page)).toBeVisible()
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(ERROR, { timeout: 10_000 })
  expect(response?.status()).toBe(200)
  await expect(page.getByRole('banner')).toContainText('Cửa hàng của Thy')
  await expect(page.getByRole('contentinfo')).toContainText('Cửa hàng của Thy')
  await expect(page.getByRole('button', { name: 'Thử lại' })).toBeVisible()
  await expect(noindex(page).first()).toBeAttached()
})

test.describe('R31: a page waits 300 ms, then shows a skeleton until its data arrives', () => {
  test('the home page shows the header, footer and tile skeleton together, in the real columns, then the products', async ({ page, request }) => {
    await slowDatabase(request, 2000)
    await page.goto('/', { waitUntil: 'commit' })
    await expect(skeleton(page)).toBeVisible()
    await expect(page.getByRole('banner')).toBeVisible()
    await expect(page.getByRole('contentinfo')).toBeVisible()
    await expect(page.getByRole('status').filter({ hasText: 'Đang tải…' })).toHaveCount(1)
    // Tab can't stop on a block: there's nothing to focus inside the skeleton.
    await expect(skeleton(page).locator('a, button, input, [tabindex]')).toHaveCount(0)
    await expectAccessibleAtBothWidths(page)

    const lefts = async (selector: string) => [...new Set((await page.locator(selector).evaluateAll((els) => els.map((el) => el.getBoundingClientRect().left))).map(Math.round))]
    const skeletonColumns = await lefts('[aria-busy="true"] li')
    const header = await page.getByRole('banner').boundingBox()
    // The header and footer stay the same elements when the products replace the skeleton.
    await page.evaluate(() => document.querySelectorAll('header, footer').forEach((el) => el.setAttribute('data-kept', '')))

    await expect(page.getByRole('heading', { level: 3, name: 'Bánh quy bơ' })).toBeVisible({ timeout: 10_000 })
    await expect(skeleton(page)).toHaveCount(0)
    expect(await lefts('main article')).toEqual(skeletonColumns)
    expect(await page.getByRole('banner').boundingBox()).toEqual(header)
    await expect(page.locator('header[data-kept], footer[data-kept]')).toHaveCount(2)
  })

  test('moving to a category by its link keeps the header and shows the category skeleton', async ({ page, request }) => {
    await page.goto('/')
    await slowDatabase(request, 2000)
    await page.evaluate(() => document.querySelector('header')?.setAttribute('data-kept', ''))
    await page.getByRole('navigation', { name: 'Danh mục' }).getByRole('link', { name: /Nước uống/ }).click()
    await expect(skeleton(page)).toBeVisible()
    await expect(page.locator('header[data-kept]')).toBeVisible()
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Nước uống', { timeout: 10_000 })
    await expect(page.locator('header[data-kept]')).toBeVisible()
  })

  test('the product page shows a skeleton of its own shape', async ({ page, request }) => {
    await slowDatabase(request, 2000)
    await page.goto('/p/nuoc-suoi-tinh-khiet', { waitUntil: 'commit' })
    await expect(skeleton(page)).toBeVisible()
    // The image and the details sit side by side on a desktop, as on the real page.
    const blocks = skeleton(page).locator('[aria-hidden="true"] > div > *')
    const [image, details] = [await blocks.nth(0).boundingBox(), await blocks.nth(1).boundingBox()]
    expect(details?.x).toBeGreaterThan((image?.x ?? 0) + (image?.width ?? 0))
    await expectAccessibleAtBothWidths(page)
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Nước suối tinh khiết', { timeout: 10_000 })
  })

  test('the skeleton doesn’t pulse under reduced motion', async ({ page, request }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await slowDatabase(request, 2000)
    await page.goto('/', { waitUntil: 'commit' })
    await expect(skeleton(page)).toBeVisible()
    expect(await skeleton(page).evaluate((el) => el.getAnimations({ subtree: true }).length)).toBe(0)
  })

  test('a database that answers in 100 ms never shows a skeleton: the first HTML already holds the products', async ({ request }) => {
    await slowDatabase(request, 100)
    const html = await (await request.get('/')).text()
    expect(html).toContain('Bánh quy bơ')
    expect(html).not.toContain('Đang tải…')
  })
})

test('R32: a database that never answers shows the product skeleton, then the error page after 10 s, with a 200', async ({ page, request }) => {
  test.setTimeout(30_000)
  await slowDatabase(request, 0)
  await database('hold')
  const response = await page.goto('/p/nuoc-suoi-tinh-khiet', { waitUntil: 'commit' })
  await expect(skeleton(page)).toBeVisible()
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(ERROR, { timeout: 15_000 })
  expect(response?.status()).toBe(200)
  await expect(page.getByRole('button', { name: 'Thử lại' })).toBeVisible()
})

test.describe('R31: while the cart loads slowly, its parts show a skeleton, never 0 or an empty cart', () => {
  /** Holds the browser's cart requests back for 2 s, so the page is ready but its cart isn't. */
  async function slowCart(page: Page) {
    await page.route('**/*', async (route) => {
      if (route.request().headers()['next-action']) await new Promise((resolve) => setTimeout(resolve, 2000))
      await route.continue()
    })
  }
  const EMPTY = 'Giỏ hàng đang trống.'

  test('the count, the desktop cart panel and the drawer', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 })
    await slowCart(page)
    await page.goto('/')
    await expect(page.getByRole('complementary', { name: 'Giỏ hàng' }).locator('.animate-pulse').first()).toBeVisible()
    await expect(page.getByRole('banner').locator('.animate-pulse')).toBeVisible()
    await page.getByRole('banner').getByRole('button', { name: 'Mở giỏ hàng', exact: true }).click()
    await expect(page.getByRole('dialog').locator('.animate-pulse').first()).toBeVisible()
    await expect(page.getByText(EMPTY)).toHaveCount(0)
    await expect(page.getByRole('dialog')).toContainText(EMPTY, { timeout: 5000 })
  })

  test('the phone cart bar', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    await cartFor(page.context(), [{ sku: 'banh-quy-bo-hop-454g', qty: 1 }])
    await slowCart(page)
    await page.goto('/')
    await expect(page.locator('[data-bottom-bar].animate-pulse')).toBeVisible()
    await expect(page.getByRole('link', { name: /^Xem giỏ hàng, 1 món/ })).toBeVisible({ timeout: 5000 })
  })

  for (const path of ['/cart', '/checkout']) {
    test(`${path} shows a skeleton of its lines and totals, said once`, async ({ page }) => {
      await slowCart(page)
      await page.goto(path)
      await expect(skeleton(page)).toBeVisible()
      await expect(page.getByRole('status').filter({ hasText: 'Đang tải…' })).toHaveCount(1)
      await expect(page.getByText(/Giỏ hàng đang trống/)).toHaveCount(0)
      await expectAccessibleAtBothWidths(page)
      await expect(page.getByText(/Giỏ hàng đang trống/)).toBeVisible({ timeout: 5000 })
    })
  }
})

test('R30, R31, R33: a slow unknown order link shows the order skeleton, then the not found page, with a 200', async ({ page, request }) => {
  await slowDatabase(request, 2000)
  const response = await page.goto('/order/khong-co-ma-nay', { waitUntil: 'commit' })
  await expect(skeleton(page)).toBeVisible()
  await expectAccessibleAtBothWidths(page)
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Không tìm thấy đơn hàng', { timeout: 10_000 })
  await expect(page.getByRole('main')).toContainText('Đường dẫn này không khớp với đơn hàng nào. Hãy kiểm tra lại đường dẫn.')
  expect(response?.status()).toBe(200)
  await expect(noindex(page).first()).toBeAttached()
})

test.describe('implement-admin-feature R32: admin pages load as the store’s pages do', () => {
  const adminNavigation = (page: Page) => page.getByRole('navigation', { name: 'Quản lý' })

  test('a slow database shows the orders skeleton inside the admin frame, then the list', async ({ page, request }) => {
    await signIn(page, '/admin/orders')
    await slowDatabase(request, 2000)
    await page.goto('/admin/orders', { waitUntil: 'commit' })
    await expect(skeleton(page)).toBeVisible()
    await expect(adminNavigation(page)).toBeVisible()
    await expectAccessibleAtBothWidths(page, ADMIN_SIZES)
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Đơn hàng', { timeout: 10_000 })
    await expect(skeleton(page)).toHaveCount(0)
  })

  test('an unreachable database shows the error page inside the admin frame, and Thử lại loads the orders once it’s back', async ({ page, request }) => {
    await signIn(page, '/admin/orders')
    await database('down')
    const response = await page.goto('/admin/orders')
    expect(response?.status()).toBeGreaterThanOrEqual(500)
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(ERROR)
    await expect(adminNavigation(page)).toBeVisible()
    await expect(noindex(page).first()).toBeAttached()

    await databaseBack(request, '/')
    await page.getByRole('button', { name: 'Thử lại' }).click()
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Đơn hàng')
  })
})

test.describe('implement-admin-feature R15, R16: saving a product with a slow or unreachable database', () => {
  const name = (page: Page) => page.getByLabel('Tên sản phẩm')
  const status = (page: Page) => page.getByRole('main').getByRole('status').filter({ hasText: /Đã lưu|Không lưu/ })

  test('a save that can’t reach the database says so, keeps what was typed and changes nothing', async ({ page, request }) => {
    await signIn(page, '/admin/products/10')
    const before = await sql`select * from products where id = 10`
    await database('down')
    await name(page).fill('Nước khoáng mới')
    await page.getByRole('button', { name: 'Lưu' }).click()
    await expect(status(page)).toHaveText('Không lưu được. Vui lòng thử lại.')
    await expect(name(page)).toHaveValue('Nước khoáng mới')
    await databaseBack(request, '/')
    expect(await sql`select * from products where id = 10`).toEqual(before)
  })

  test('while a save is on its way its button reads Đang lưu…, a second press sends nothing, then it says Đã lưu.', async ({ page, request }) => {
    await signIn(page, '/admin/products/10')
    await slowDatabase(request, 500)
    let saves = 0
    page.on('request', (r) => {
      if (r.method() === 'POST' && r.headers()['next-action']) saves++
    })
    const button = page.getByRole('button', { name: /^(Lưu|Đang lưu…)$/ })
    await button.click()
    await expect(button).toHaveText('Đang lưu…')
    // Press it while the save is still on its way: an ordinary click waits until the button can be used again.
    await button.click({ force: true })
    await expect(status(page)).toHaveText('Đã lưu.', { timeout: 10_000 })
    await expect(button).toHaveText('Lưu')
    expect(saves).toBe(1)
  })
})
