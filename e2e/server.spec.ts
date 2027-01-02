import { expect, test, type Page } from '@playwright/test'
import { cartFor, sql } from './db'
import { ORDER, PAGES, seed } from './seed'

const UNKNOWN = ['/khong-co-trang-nay', '/c/khong-co', '/p/khong-co']

test('unknown addresses answer 404 and every real page answers 200', async ({ request }) => {
  for (const path of UNKNOWN) expect((await request.get(path)).status(), path).toBe(404)
  for (const path of ['/', '/c/do-an-vat', '/p/nuoc-suoi-tinh-khiet', '/cart', `/order/${ORDER.code}`]) {
    expect((await request.get(path)).status(), path).toBe(200)
  }
})

test('unknown addresses, categories and products show the not found page', async ({ page }) => {
  for (const path of UNKNOWN) {
    await page.goto(path)
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Không tìm thấy trang')
  }
})

test('not found pages tell search engines not to index them, and a real product page doesn’t', async ({ page }) => {
  const noindex = page.locator('head meta[name="robots"][content="noindex"]')
  for (const path of UNKNOWN) {
    await page.goto(path)
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Không tìm thấy trang')
    await expect(noindex.first(), path).toBeAttached()
  }
  await page.goto('/p/nuoc-suoi-tinh-khiet')
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Nước suối tinh khiết')
  await expect(noindex).toHaveCount(0)
})

test('R30, R33: an unknown or old order link answers 404 and says the link matches no order', async ({ page, request }) => {
  for (const path of ['/order/THY-123456', '/order/khong-co-ma-nay']) {
    expect((await request.get(path)).status(), path).toBe(404)
    await page.goto(path)
    const main = page.getByRole('main')
    await expect(main.getByRole('heading', { level: 1 })).toHaveText('Không tìm thấy đơn hàng')
    await expect(main).toContainText('Đường dẫn này không khớp với đơn hàng nào. Hãy kiểm tra lại đường dẫn.')
    await expect(main).not.toContainText('trình duyệt')
    await expect(page.locator('head meta[name="robots"][content="noindex"]').first(), path).toBeAttached()
  }
})

test('R34: the footer says this is a demo store whose orders won’t be delivered', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByRole('contentinfo')).toContainText('Đây là cửa hàng demo. Đơn hàng sẽ không được giao và không có thanh toán thật.')
})

test('every page keeps the store title, description, icon and Vietnamese language', async ({ page }) => {
  for (const path of PAGES) {
    await page.goto(path)
    await expect(page.locator('html')).toHaveAttribute('lang', 'vi')
    await expect(page).toHaveTitle(/Cửa hàng của Thy/)
    await expect(page.locator('meta[name="description"]')).toHaveAttribute('content', 'Tạp hóa gần nhà. Giao hàng trong 2 giờ.')
    await expect(page.locator('#site-search').first()).toHaveAttribute('placeholder', 'Tìm sản phẩm…')
    await expect(page.locator('link[rel="icon"]')).toHaveAttribute('href', /\/favicon\.svg/)
  }
})

test('moving to a product page and back happens without reloading the page', async ({ page }) => {
  await page.goto('/')
  await page.evaluate(() => Object.assign(window, { stillThisPage: true }))
  await page.getByRole('link', { name: 'Bánh quy bơ' }).click()
  await expect(page).toHaveURL(/\/p\/banh-quy-bo$/)
  expect(await page.evaluate(() => 'stillThisPage' in window)).toBe(true)
  await page.goBack()
  await expect(page).toHaveURL(/\/$/)
  expect(await page.evaluate(() => 'stillThisPage' in window)).toBe(true)
})

test.describe('with JavaScript turned off', () => {
  test.use({ javaScriptEnabled: false })

  const results = (page: Page) => page.getByRole('region', { name: 'Kết quả' })

  test('the product page has its details, description and similar products', async ({ page }) => {
    const [product] = await sql<{ description: string }[]>`select description from products where slug = 'nuoc-suoi-tinh-khiet'`
    await page.goto('/p/nuoc-suoi-tinh-khiet')
    const main = page.getByRole('main')
    await expect(main.getByRole('heading', { level: 1 })).toHaveText('Nước suối tinh khiết')
    await expect(main).toContainText(/5\.000\s₫\s*\/\s*Chai 500 ml/)
    await expect(main).toContainText('10.000 ₫/L')
    await expect(main).toContainText(product.description)
    await expect(page.getByRole('region', { name: 'Có thể bạn cũng thích' }).getByRole('heading', { level: 3 })).toHaveCount(4)
  })

  test('the home page has the banner and all 24 products', async ({ page }) => {
    await page.goto('/')
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Giao hàng trong 2 giờ')
    await expect(page.getByRole('region', { name: 'Tất cả sản phẩm' }).getByRole('heading', { level: 3 })).toHaveCount(24)
  })

  test('the deals page lists the three deals with their badge and old price', async ({ page }) => {
    await page.goto('/deals')
    await expect(results(page).getByRole('heading', { level: 3 })).toHaveText(['Hạt điều rang muối', 'Nước suối tinh khiết', 'Nước giặt'])
    await expect(results(page)).toContainText('-15%')
    await expect(results(page).locator('s').first()).toContainText('135.000 ₫')
  })

  test('search shows its results, or says there are none', async ({ page }) => {
    await page.goto('/search?q=banh')
    await expect(results(page)).toContainText('Bánh quy bơ')
    await page.goto('/search?q=xyz123')
    await expect(results(page)).toContainText('Không tìm thấy sản phẩm nào cho "xyz123"')
  })

  test('a category arrives filtered and sorted as its address says', async ({ page }) => {
    const rows = await sql<{ name: string }[]>`
      select p.name from products p
      join categories c on c.id = p.category_id
      join product_variants v on v.product_id = p.id and v.position = 1
      where c.slug = 'banh-quy-banh-gao'
      order by coalesce(v.deal_price, v.price)`
    const expected = rows.map((r) => r.name)
    await page.goto('/c/do-an-vat?sub=banh-quy-banh-gao&sort=price-asc')
    await expect(results(page).getByRole('heading', { level: 3 })).toHaveText(expected)
  })

  // An unknown product or category is drawn in the browser, so only an unknown address has it with JavaScript off.
  test('an unknown address shows the not found page', async ({ page }) => {
    await page.goto('/khong-co-trang-nay')
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Không tìm thấy trang')
  })
})

test('the server never sends a cart count of 0, an empty cart or a missing order', async ({ request }) => {
  const home = await (await request.get('/')).text()
  expect(home).not.toContain('Mở giỏ hàng, 0 món')
  expect(home).not.toContain('Giỏ hàng đang trống.')
  expect(await (await request.get(`/order/${ORDER.code}`)).text()).not.toContain('Không tìm thấy đơn hàng')
})

test('the shopper’s cart shows once the page has loaded, and an order arrives with the page', async ({ page, request }) => {
  expect(await (await request.get(`/order/${ORDER.code}`)).text()).toContain(ORDER.name)
  await cartFor(page.context(), [{ sku: 'hat-dieu-rang-muoi-hu-250g', qty: 3 }])
  await page.goto('/')
  await expect(page.getByRole('banner').getByRole('button', { name: 'Mở giỏ hàng, 3 món' })).toBeVisible()
  await page.goto(`/order/${ORDER.code}`)
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(`Cảm ơn ${ORDER.name}!`)
})

/**
 * Opens each page, checks none says anything is saved in this browser (R34), and returns the console errors and
 * warnings, leaving out the browser's report of a 404 page.
 */
async function consoleProblems(page: Page) {
  const problems: string[] = []
  page.on('console', (m) => {
    // A not found page answers 404 on purpose, and the browser reports that as an error.
    const own404 = m.text().startsWith('Failed to load resource') && m.text().includes('404') && m.location().url === page.url()
    if (['error', 'warning'].includes(m.type()) && !own404) problems.push(`${page.url()} ${m.type()}: ${m.text().slice(0, 200)}`)
  })
  for (const path of PAGES) {
    await page.goto(path, { waitUntil: 'networkidle' })
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
    await expect(page.locator('body'), path).not.toContainText('trình duyệt này')
  }
  return problems
}

test('R19, R34: no page logs an error or warning or mentions this browser, with an empty browser', async ({ page }) => {
  expect(await consoleProblems(page)).toEqual([])
})

test('R19, R34: no page logs an error or warning or mentions this browser, with a saved cart and order', async ({ page }) => {
  await seed(page)
  expect(await consoleProblems(page)).toEqual([])
})

test.describe('before the page has started up', () => {
  // Hold the page's scripts back, so there's a reliable moment to act before the page starts up.
  test.beforeEach(async ({ page }) => {
    await page.route('**/_next/static/chunks/**/*.js', async (route) => {
      await new Promise((resolve) => setTimeout(resolve, 1500))
      await route.continue()
    })
  })

  const search = (page: Page) => page.getByRole('searchbox', { name: 'Tìm sản phẩm' })
  const cartButton = (page: Page) => page.getByRole('banner').getByRole('button', { name: /^Mở giỏ hàng/ })

  /** Fails if the page has started up already: until then the cart button has no count. */
  async function notStartedYet(page: Page) {
    expect(await cartButton(page).getAttribute('aria-label')).toBe('Mở giỏ hàng')
  }

  async function openEarly(page: Page, path: string) {
    await page.goto(path, { waitUntil: 'domcontentloaded' })
    await notStartedYet(page)
  }

  /** Clicks the box and types, as a shopper would. A box that can't be used yet ignores both. */
  async function typeEarly(page: Page) {
    await search(page).click({ force: true })
    await page.keyboard.type('nuoc suoi')
  }

  async function lookOfBox(page: Page) {
    return search(page).evaluate((el) => {
      const s = getComputedStyle(el)
      return { background: s.backgroundColor, opacity: s.opacity, placeholder: el.getAttribute('placeholder') }
    })
  }

  test('the search box takes no focus or text until the page has started up, then works', async ({ page }) => {
    for (const [path, address] of [['/', ''], ['/cart', ''], ['/search?q=banh', 'banh']]) {
      await openEarly(page, path)
      await typeEarly(page)
      // Read once, without waiting, while the page still hasn't started up.
      const early = await search(page).evaluate((el: HTMLInputElement) => ({ focused: el === document.activeElement, value: el.value }))
      await notStartedYet(page)
      expect(early.focused, path).toBe(false)
      // On the results page the box may still be the empty stand-in, or already show the address's search.
      expect(['', address], path).toContain(early.value)

      await expect(cartButton(page)).toHaveAccessibleName('Mở giỏ hàng, 0 món')
      await expect(search(page), path).toHaveValue(address)
      await search(page).fill('nuoc suoi')
      await expect(search(page), path).toHaveValue('nuoc suoi')
    }
  })

  test('Enter in the search box before the page has started up leaves the page as it is', async ({ page }) => {
    await openEarly(page, '/')
    await typeEarly(page)
    await page.keyboard.press('Enter')
    await expect(cartButton(page)).toHaveAccessibleName('Mở giỏ hàng, 0 món')
    await expect(page).toHaveURL(/\/$/)
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Giao hàng trong 2 giờ')
  })

  test('the search box looks the same before and after the page has started up', async ({ page }) => {
    await openEarly(page, '/')
    const before = await lookOfBox(page)
    await notStartedYet(page)
    await expect(cartButton(page)).toHaveAccessibleName('Mở giỏ hàng, 0 món')
    expect(await lookOfBox(page)).toEqual(before)
  })

  test('trying the search box before the page has started up logs no error or warning', async ({ page }) => {
    const problems: string[] = []
    page.on('console', (m) => {
      if (['error', 'warning'].includes(m.type())) problems.push(`${m.type()}: ${m.text().slice(0, 200)}`)
    })
    await openEarly(page, '/')
    await typeEarly(page)
    await expect(cartButton(page)).toHaveAccessibleName('Mở giỏ hàng, 0 món')
    await page.waitForLoadState('networkidle')
    expect(problems).toEqual([])
  })
})
