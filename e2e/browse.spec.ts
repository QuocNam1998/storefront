import { expect, test, type Locator, type Page } from '@playwright/test'
import { cartFor } from './db'
import { tabTo } from './keyboard'
import { answered, productInfo, productInfoRows } from './shopper'

const results = (page: Page) => page.getByRole('region', { name: 'Kết quả' })

async function box(locator: Locator) {
  const b = await locator.boundingBox()
  if (!b) throw new Error(`${locator} is not visible`)
  return b
}
async function listedNames(page: Page): Promise<string[]> {
  const names = results(page).getByRole('heading', { level: 3 })
  // Reading every heading doesn't wait for the page, so wait for the first tile before reading.
  await names.first().waitFor()
  return names.allTextContents()
}

/** Each tile's current price, read from the first đồng amount on it (the old price comes after). */
async function listedPrices(page: Page): Promise<number[]> {
  const texts = await results(page).locator('article').allInnerTexts()
  return texts.map((t) => Number(/([\d.]+)\s₫/.exec(t)?.[1].replaceAll('.', '')))
}

test('a subcategory filter narrows the category and survives a reload', async ({ page }) => {
  await page.goto('/c/nuoc-uong')
  await page.getByRole('button', { name: 'Nước suối', exact: true }).click()
  await expect(page).toHaveURL(/[?&]sub=nuoc-suoi/)
  await expect(results(page)).toContainText('2 sản phẩm')
  expect(await listedNames(page)).toEqual(['Nước suối tinh khiết', 'Nước khoáng thiên nhiên'])

  await page.reload()
  await expect(page.getByRole('button', { name: 'Nước suối', exact: true })).toHaveAttribute('aria-pressed', 'true')
  expect(await listedNames(page)).toEqual(['Nước suối tinh khiết', 'Nước khoáng thiên nhiên'])
})

test('sorting by price lists each product no cheaper than the one before', async ({ page }) => {
  await page.goto('/c/do-an-vat')
  await page.getByRole('combobox', { name: 'Sắp xếp' }).click()
  await page.getByRole('option', { name: 'Giá thấp đến cao', exact: true }).click()
  await expect(page).toHaveURL(/[?&]sort=price-asc/)
  // The list re-sorts a moment after the address changes, so check again until it has.
  await expect(async () => {
    const prices = await listedPrices(page)
    expect(prices).toHaveLength(8)
    expect(prices).toEqual([...prices].sort((a, b) => a - b))
  }).toPass()
})

test('in-stock only hides products that are sold out', async ({ page }) => {
  await page.goto('/c/nhu-yeu-pham')
  expect(await listedNames(page)).toContain('Dầu gội')
  // The box ticks once the address updates, a moment after the click.
  await page.getByLabel('Chỉ hiện hàng còn').click()
  await expect(page.getByLabel('Chỉ hiện hàng còn')).toBeChecked()
  await expect(page).toHaveURL(/[?&]stock=in/)
  await expect(results(page)).toContainText('7 sản phẩm')
  expect(await listedNames(page)).not.toContain('Dầu gội')
})

test('the home page shows the delivery banner, then every product in one grid', async ({ page, isMobile }) => {
  await page.goto('/')
  const main = page.getByRole('main')
  await expect(main.getByRole('heading', { level: 1 })).toHaveText('Giao hàng trong 2 giờ')
  await expect(main).toContainText('Miễn phí giao hàng cho đơn từ 300.000 ₫')

  const all = main.getByRole('region', { name: 'Tất cả sản phẩm' })
  await expect(all).toContainText('24 sản phẩm')
  const names = all.getByRole('heading', { level: 3 })
  await expect(names).toHaveCount(24)
  await expect(names.first()).toHaveText('Khoai tây chiên vị tảo biển')
  await expect(names.last()).toHaveText('Nước mắm')
  const columns = await all.getByRole('article').evaluateAll((tiles) => {
    const tops = tiles.map((t) => t.getBoundingClientRect().top)
    return tops.filter((top) => top === tops[0]).length
  })
  expect(columns).toBe(isMobile ? 2 : 3)
  expect(await page.locator('html').evaluate((html) => html.scrollWidth <= html.clientWidth)).toBe(true)

  await main.getByRole('link', { name: 'Xem ưu đãi' }).click()
  await expect(page).toHaveURL(/\/deals$/)
})

test('below desktop width the categories show as a row of icon tiles instead of the sidebar', async ({ page, isMobile }) => {
  test.skip(!isMobile, 'The icon row replaces the sidebar on phones')
  await page.goto('/')
  const row = page.getByRole('navigation', { name: 'Danh mục' })
  await expect(row.getByRole('link')).toHaveText(['Đồ ăn vặt', 'Nước uống', 'Nhu yếu phẩm', 'Ưu đãi'])
  await row.getByRole('link', { name: 'Ưu đãi' }).click()
  await expect(page).toHaveURL(/\/deals$/)
  await expect(row.getByRole('link', { name: 'Ưu đãi' })).toHaveAttribute('aria-current', 'page')
})

test('the shop layout has the sidebar and cart panel from 1280 px, and the icon row below that', async ({ page, isMobile }) => {
  test.skip(isMobile, 'Sets its own window sizes')
  await page.setViewportSize({ width: 1280, height: 800 })
  await page.goto('/')
  const nav = page.getByRole('navigation', { name: 'Danh mục' })
  const panel = page.getByRole('complementary', { name: 'Giỏ hàng' })
  await expect(panel).toBeVisible()
  await expect(nav.getByRole('link').first()).toHaveText(/^Tất cả/)

  await page.setViewportSize({ width: 1024, height: 800 })
  await expect(panel).toBeHidden()
  await expect(nav.getByRole('link')).toHaveText(['Đồ ăn vặt', 'Nước uống', 'Nhu yếu phẩm', 'Ưu đãi'])
  await page.getByRole('button', { name: 'Thêm Bánh quy bơ vào giỏ' }).click()
  await expect(page.getByRole('link', { name: /^Xem giỏ hàng, \d+ món/ })).toBeHidden()
  await page.getByRole('button', { name: 'Mở giỏ hàng, 1 món' }).click()
  await expect(page.getByRole('dialog')).toBeVisible()
})

test('the deals page lists exactly the products with a pack on a deal', async ({ page }) => {
  await page.goto('/deals')
  expect(await listedNames(page)).toEqual(['Hạt điều rang muối', 'Nước suối tinh khiết', 'Nước giặt'])
})

test('the header search ignores accents and case', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('searchbox', { name: 'Tìm sản phẩm' }).fill('nuoc suoi')
  await page.getByRole('searchbox', { name: 'Tìm sản phẩm' }).press('Enter')
  await expect(page).toHaveURL(/\/search\?q=nuoc(%20|\+)suoi$/)
  // A keyboard shopper stays in the search box, instead of being sent back to the top of the page.
  await expect(page.getByRole('searchbox', { name: 'Tìm sản phẩm' })).toBeFocused()
  expect(await listedNames(page)).toContain('Nước suối tinh khiết')

  await page.goto('/search?q=banh')
  expect(await listedNames(page)).toEqual(expect.arrayContaining(['Bánh quy bơ', 'Bánh gạo nướng vị ngọt']))
})

test('the header search box shows the address search, and the earlier one after Back', async ({ page }) => {
  const search = page.getByRole('searchbox', { name: 'Tìm sản phẩm' })
  await page.goto('/search?q=banh')
  await expect(search).toHaveValue('banh')
  await page.goto('/')
  await expect(search).toHaveValue('')

  await page.goto('/search?q=nuoc')
  await search.fill('banh')
  await search.press('Enter')
  await expect(page).toHaveURL(/\/search\?q=banh$/)
  await page.goBack()
  await expect(page).toHaveURL(/\/search\?q=nuoc$/)
  await expect(search).toHaveValue('nuoc')
})

test('a search with no results says so and links to the three categories', async ({ page }) => {
  await page.goto('/search?q=xyz123')
  await expect(results(page)).toContainText('Không tìm thấy sản phẩm nào cho "xyz123"')
  for (const name of ['Đồ ăn vặt', 'Nước uống', 'Nhu yếu phẩm']) {
    await expect(results(page).getByRole('link', { name })).toBeVisible()
  }
  await results(page).getByRole('link', { name: 'Nước uống' }).click()
  await expect(page).toHaveURL(/\/c\/nuoc-uong$/)
})

test('a chosen pack and quantity go into the cart from the product page', async ({ page }) => {
  await page.goto('/p/nuoc-suoi-tinh-khiet')
  await page.getByRole('radio', { name: /Thùng 24 chai/ }).click()
  await expect(page.getByRole('main')).toContainText('-14%')
  await page.getByRole('button', { name: 'Tăng số lượng' }).click()
  await page.getByRole('button', { name: 'Thêm vào giỏ' }).click()

  const drawer = page.getByRole('dialog')
  await expect(drawer).toContainText('Thùng 24 chai')
  await expect(drawer.getByRole('listitem')).toHaveCount(1)
  await expect(drawer.getByRole('group')).toHaveText('2')
})

test('similar products are the first four, starting with the same subcategory', async ({ page }) => {
  await page.goto('/p/nuoc-suoi-tinh-khiet')
  const similar = page.getByRole('region', { name: 'Có thể bạn cũng thích' }).getByRole('heading', { level: 3 })
  await expect(similar).toHaveCount(4)
  await expect(similar.first()).toHaveText('Nước khoáng thiên nhiên')
})

test('the desktop product page shows its parts in order', async ({ page, isMobile }) => {
  test.skip(isMobile, 'The phone layout is checked on its own')
  await page.goto('/p/nuoc-suoi-tinh-khiet')
  const crumbs = page.getByRole('navigation', { name: 'Đường dẫn' })
  await expect(crumbs.getByRole('link')).toHaveText(['Trang chủ', 'Nước uống'])
  await expect(crumbs).toContainText('Nước suối tinh khiết')

  const main = page.getByRole('main')
  await expect(main).toContainText(/5\.000\s₫\s*\/\s*Chai 500 ml/)
  await expect(main).toContainText('10.000 ₫/L')
  const parts = [
    main.getByRole('link', { name: 'Nước uống', exact: true }).last(),
    main.getByRole('heading', { level: 1 }),
    main.getByRole('heading', { name: 'Chọn loại' }),
    main.getByRole('button', { name: /^Thêm vào giỏ ·/ }),
    main.getByText('Thanh toán khi nhận hàng (COD)'),
    main.getByRole('heading', { name: 'Mô tả sản phẩm' }),
    main.getByRole('heading', { name: 'Thông tin', exact: true }),
    main.getByRole('heading', { name: 'Có thể bạn cũng thích' }),
  ]
  const tops = []
  for (const part of parts) tops.push((await box(part)).y)
  expect(tops).toEqual([...tops].sort((a, b) => a - b))
  await expect(main.getByRole('button', { name: 'Mua ngay' })).toBeVisible()
})

test('the add button shows the total for the chosen pack and quantity, and packs can be chosen by keyboard', async ({ page }) => {
  await page.goto('/p/nuoc-suoi-tinh-khiet')
  await page.getByRole('radio', { name: /Thùng 24 chai/ }).click()
  await page.getByRole('button', { name: 'Tăng số lượng' }).click()
  await expect(page.getByRole('button', { name: /^Thêm vào giỏ ·/ })).toHaveText('Thêm vào giỏ · 198.000 ₫')

  await page.getByRole('radio', { name: /Chai 500 ml/ }).click()
  await page.keyboard.press('ArrowRight')
  await expect(page.getByRole('radio', { name: /Lốc 6 chai/ })).toBeFocused()
  await page.keyboard.press('Space')
  await expect(page.getByRole('radio', { name: /Lốc 6 chai/ })).toBeChecked()
})

test('on a phone the product page has no header, puts back and cart buttons on the photo and fixes the add bar to the bottom', async ({ page, isMobile }) => {
  test.skip(!isMobile, 'The phone layout of the product page')
  await page.goto('/')
  await page.getByRole('link', { name: 'Bánh quy bơ' }).click()
  await expect(page).toHaveURL(/\/p\/banh-quy-bo$/)
  await expect(page.getByRole('banner')).toHaveCount(0)
  await expect(page.getByRole('searchbox')).toHaveCount(0)

  const bar = page.locator('[data-bottom-bar]')
  await expect(bar.getByRole('button', { name: /^Thêm vào giỏ ·/ })).toBeVisible()
  const windowHeight = await page.evaluate(() => window.innerHeight)
  const barBox = await box(bar)
  expect(barBox.y + barBox.height).toBe(windowHeight)
  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight))
  const footer = await box(page.getByRole('contentinfo'))
  expect(footer.y + footer.height).toBeLessThanOrEqual((await box(bar)).y)

  await page.getByRole('button', { name: 'Mở giỏ hàng, 0 món' }).click()
  await expect(page.getByRole('dialog')).toBeVisible()
  await page.keyboard.press('Escape')
  await page.getByRole('button', { name: 'Quay lại' }).click()
  await expect(page).toHaveURL(/\/$/)

  await page.goto('/p/banh-quy-bo')
  await page.getByRole('button', { name: 'Quay lại' }).click()
  await expect(page).toHaveURL(/\/$/)
})

test('from 768 px the product page has the site header and no photo buttons', async ({ page, isMobile }) => {
  test.skip(isMobile, 'Sets its own window size')
  await page.setViewportSize({ width: 768, height: 900 })
  await page.goto('/p/banh-quy-bo')
  await expect(page.getByRole('banner')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Quay lại' })).toHaveCount(0)
  await page.getByRole('banner').getByRole('button', { name: /^Mở giỏ hàng/ }).click()
  await expect(page.getByRole('dialog')).toBeVisible()
})

test('product-details R2: Thông tin is a card beside the description on desktop, and a cream box inside the description card on a phone', async ({ page, isMobile }) => {
  await page.goto('/p/nuoc-ep-cam')
  const description = await box(page.getByRole('region', { name: 'Mô tả sản phẩm' }))
  const info = productInfo(page)
  const infoBox = await box(info)
  const heading = await box(info.getByRole('heading', { name: 'Thông tin' }))
  const background = (locator: Locator) => locator.evaluate((e) => getComputedStyle(e).backgroundColor)
  if (isMobile) {
    expect(infoBox.y).toBeGreaterThanOrEqual(description.y + description.height)
    expect(heading.width).toBeLessThanOrEqual(1)
    // The card around both is white, and the table's box is the cream of the page.
    expect(await background(info.locator('xpath=..'))).toBe('rgb(255, 255, 255)')
    expect(await background(info)).toBe(await background(page.locator('body')))
    return
  }
  expect(infoBox.y).toBe(description.y)
  expect(infoBox.x).toBeGreaterThan(description.x + description.width)
  expect(heading.width).toBeGreaterThan(1)
  expect(await background(info)).toBe('rgb(255, 255, 255)')
})

test('product-details R3: a product with no origin or storage text shows only Quy cách', async ({ page }) => {
  await page.goto('/p/nuoc-suoi-tinh-khiet')
  expect(await productInfoRows(page)).toEqual([['Quy cách', 'Chai 500 ml']])
})

test('product-details R5, R6: Nước ép cam’s storage text is in the table, not its description, and the table has nothing to focus', async ({ page }) => {
  await page.goto('/p/nuoc-ep-cam')
  expect(await productInfoRows(page)).toEqual([
    ['Quy cách', 'Chai 1 L'],
    ['Bảo quản', 'Bảo quản lạnh'],
  ])
  await expect(page.getByRole('region', { name: 'Mô tả sản phẩm' })).not.toContainText('Bảo quản lạnh')
  await expect(productInfo(page).locator('a, button, input, select, textarea, [tabindex]')).toHaveCount(0)
})

test('every product page lists the delivery promise, the free-delivery rule and cash on delivery', async ({ page }) => {
  await page.goto('/p/banh-quy-bo')
  const main = page.getByRole('main')
  for (const text of ['Giao hàng trong 2 giờ', 'Miễn phí giao hàng cho đơn từ 300.000 ₫', 'Thanh toán khi nhận hàng (COD)']) {
    await expect(main.getByText(text, { exact: true })).toBeVisible()
  }
})

test('a low-stock product page says so and still lets the product be added', async ({ page }) => {
  await page.goto('/p/nuoc-dua-dong-hop')
  await expect(page.getByRole('main')).toContainText('Sắp hết hàng')
  await expect(page.getByRole('button', { name: 'Thêm vào giỏ' })).toBeEnabled()
})

test('an out-of-stock product says so and cannot be added', async ({ page }) => {
  await page.goto('/p/dau-goi')
  await expect(page.getByRole('main')).toContainText('Hết hàng')
  await expect(page.getByRole('button', { name: 'Thêm vào giỏ' })).toBeDisabled()
  await expect(page.getByRole('button', { name: 'Mua ngay' })).toBeDisabled()
})

test('the header has the logo, the search field and the cart button, and no category row', async ({ page, isMobile }) => {
  await page.goto('/c/do-an-vat')
  const header = page.getByRole('banner')
  await expect(header.getByRole('navigation')).toHaveCount(0)
  const footer = page.getByRole('contentinfo')
  for (const name of ['Đồ ăn vặt', 'Nước uống', 'Nhu yếu phẩm']) await expect(footer.getByRole('link', { name })).toBeVisible()

  const tile = page.getByRole('article').filter({ hasText: 'Bánh quy bơ' })
  await tile.getByRole('button', { name: /^Thêm/ }).click()
  for (let i = 0; i < 3; i++) await tile.getByRole('button', { name: 'Tăng số lượng' }).click()
  const cart = header.getByRole('button', { name: 'Mở giỏ hàng, 4 món' })
  await expect(cart.getByText('4', { exact: true })).toBeVisible()
  if (isMobile) await expect(cart.getByText('Giỏ hàng')).toBeHidden()
  else await expect(cart.getByText('Giỏ hàng')).toBeVisible()

  const logo = header.getByRole('link', { name: 'Cửa hàng của Thy' })
  const search = header.getByRole('searchbox', { name: 'Tìm sản phẩm' })
  const [logoBox, searchBox] = [await box(logo), await box(search)]
  // On a phone the search field gets its own row under the logo; on desktop they share one.
  if (isMobile) expect(searchBox.y).toBeGreaterThan(logoBox.y + logoBox.height)
  else expect(searchBox.y).toBeLessThan(logoBox.y + logoBox.height)

  await cart.click()
  await expect(page.getByRole('dialog')).toBeVisible()
  await page.keyboard.press('Escape')
  await logo.click()
  await expect(page).toHaveURL(/\/$/)
})

test('tile buttons in one grid row line up, and read Thêm vào giỏ on desktop and Thêm on a phone', async ({ page, isMobile }) => {
  await page.goto('/c/do-an-vat')
  const buttons = page.getByRole('article').getByRole('button', { name: /^Thêm/ })
  // The first row mixes a two-line name with a one-line one.
  const lastInRow = isMobile ? 1 : 2
  expect((await box(buttons.nth(lastInRow))).y).toBe((await box(buttons.nth(0))).y)
  await expect(buttons.first()).toHaveText(isMobile ? 'Thêm' : 'Thêm vào giỏ', { useInnerText: true })
})

test('the desktop sidebar lists every category with its count and marks the current one', async ({ page, isMobile }) => {
  test.skip(isMobile, 'The sidebar is for desktop widths')
  await page.goto('/c/do-an-vat')
  const sidebar = page.getByRole('navigation', { name: 'Danh mục' })
  await expect(sidebar.getByRole('link')).toHaveText([/^Tất cả\s*24$/, /^Đồ ăn vặt\s*8$/, /^Nước uống\s*8$/, /^Nhu yếu phẩm\s*8$/, /^Ưu đãi\s*3$/])
  await expect(sidebar.getByRole('link', { name: /Đồ ăn vặt/ })).toHaveAttribute('aria-current', 'page')
  await sidebar.getByRole('link', { name: /Nước uống/ }).click()
  await expect(page).toHaveURL(/\/c\/nuoc-uong$/)
})

test('the desktop cart panel shows the cart, updates with the tiles and stays in view', async ({ page, isMobile }) => {
  test.skip(isMobile, 'The cart panel is for desktop widths')
  await page.goto('/c/do-an-vat')
  const panel = page.getByRole('complementary', { name: 'Giỏ hàng' })
  await expect(panel).toContainText('Giỏ hàng đang trống.')
  await expect(panel.getByRole('link', { name: /Thanh toán/ })).toHaveCount(0)

  const tile = page.getByRole('article').filter({ hasText: 'Bánh quy bơ' })
  await tile.getByRole('button', { name: /^Thêm/ }).click()
  await expect(panel).toContainText('Bánh quy bơ')
  await expect(panel).toContainText(/Phí giao hàng\s*20\.000\s₫/)
  await expect(panel).toContainText(/Tổng cộng\s*109\.000\s₫/)
  await panel.getByRole('button', { name: 'Tăng số lượng' }).click()
  await expect(tile.getByRole('group')).toHaveText('2 trong giỏ')

  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight))
  await expect(panel).toBeInViewport()
  await panel.getByRole('link', { name: /Thanh toán/ }).click()
  await expect(page).toHaveURL(/\/checkout$/)
})

test('the phone cart bar shows once the cart has items, never covers the footer, and opens the cart', async ({ page, isMobile }) => {
  test.skip(!isMobile, 'The cart bar is for phones')
  await page.goto('/c/do-an-vat')
  // The footer has its own plain "Xem giỏ hàng" link; the bar's name also carries the count and subtotal.
  const bar = page.getByRole('link', { name: /^Xem giỏ hàng, \d+ món/ })
  await expect(bar).toHaveCount(0)

  await page.getByRole('article').filter({ hasText: 'Bánh quy bơ' }).getByRole('button', { name: /^Thêm/ }).click()
  await expect(bar).toHaveAccessibleName('Xem giỏ hàng, 1 món, 89.000 ₫')
  await expect(bar).toContainText('Giỏ hàng')

  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight))
  const [footer, barBox] = [await box(page.getByRole('contentinfo')), await box(bar)]
  expect(footer.y + footer.height).toBeLessThanOrEqual(barBox.y)

  await bar.click()
  await expect(page).toHaveURL(/\/cart$/)
})

test('a tile turns Thêm into a quantity control and back', async ({ page }) => {
  await page.goto('/c/do-an-vat')
  const tile = page.getByRole('article').filter({ hasText: 'Bánh quy bơ' })
  await tile.getByRole('button', { name: /^Thêm/ }).click()
  await expect(page.getByRole('button', { name: 'Mở giỏ hàng, 1 món' })).toBeAttached()
  await expect(tile.getByRole('group')).toHaveText('1 trong giỏ')

  await tile.getByRole('button', { name: 'Tăng số lượng' }).click()
  await tile.getByRole('button', { name: 'Tăng số lượng' }).click()
  await expect(tile.getByRole('group')).toHaveText('3 trong giỏ')

  for (let i = 0; i < 3; i++) await tile.getByRole('button', { name: 'Giảm số lượng' }).click()
  await expect(tile.getByRole('button', { name: /^Thêm/ })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Mở giỏ hàng, 0 món' })).toBeAttached()
})

const EDGES = ['top', 'bottom', 'top left corner', 'top right corner', 'bottom left corner', 'bottom right corner']
// Headless Chromium repaints some smoothed border pixels 1 or 2 levels lighter when a hovered button fades.
// A fill over the border moves them 8 levels or more.
const NOISE = 4

/** The largest change in any colour channel between two screenshots of the same size, out of 255. */
async function largestChange(page: Page, a: Buffer, b: Buffer) {
  return page.evaluate(async ([a, b]) => {
    const pixels = async (base64: string) => {
      const image = await createImageBitmap(await (await fetch(`data:image/png;base64,${base64}`)).blob())
      const canvas = new OffscreenCanvas(image.width, image.height).getContext('2d')
      if (!canvas) throw new Error('No canvas to read the screenshot with')
      canvas.drawImage(image, 0, 0)
      return canvas.getImageData(0, 0, image.width, image.height).data
    }
    const [pa, pb] = [await pixels(a), await pixels(b)]
    return pa.reduce((most, value, i) => Math.max(most, Math.abs(value - pb[i])), 0)
  }, [a.toString('base64'), b.toString('base64')])
}

/** Screenshots of a stepper's top and bottom edges and its four corners, in the order of EDGES. */
async function stepperEdges(page: Page, stepper: Locator) {
  const { x, y, width, height } = await box(stepper)
  const clips = [
    { x, y, width, height: 2 },
    { x, y: y + height - 2, width, height: 2 },
    { x, y, width: 10, height: 10 },
    { x: x + width - 10, y, width: 10, height: 10 },
    { x, y: y + height - 10, width: 10, height: 10 },
    { x: x + width - 10, y: y + height - 10, width: 10, height: 10 },
  ]
  return Promise.all(clips.map((clip) => page.screenshot({ clip, animations: 'disabled' })))
}

/** Hovering each button that can be pressed must leave the stepper's edges as they were, and change how the button looks. */
async function expectHoverInsideBorder(page: Page, stepper: Locator, where: string) {
  await stepper.scrollIntoViewIfNeeded()
  await page.mouse.move(0, 0)
  const away = await stepperEdges(page, stepper)
  for (const name of ['Giảm số lượng', 'Tăng số lượng']) {
    const button = stepper.getByRole('button', { name })
    if ((await button.getAttribute('aria-disabled')) === 'true') continue
    const looks = await button.screenshot({ animations: 'disabled' })
    await button.hover()
    const hovered = await stepperEdges(page, stepper)
    const changes = await Promise.all(hovered.map((shot, i) => largestChange(page, away[i], shot)))
    const changed = EDGES.map((edge, i) => `${edge} by ${changes[i]}`).filter((_, i) => changes[i] > NOISE)
    expect.soft(changed, `${where}: edges changed by hovering ${name}`).toEqual([])
    const hoveredLooks = await button.screenshot({ animations: 'disabled' })
    expect.soft(await largestChange(page, looks, hoveredLooks), `${where}: ${name} looks the same hovered`).toBeGreaterThan(NOISE)
    await page.mouse.move(0, 0)
  }
}

/** A button that can't be pressed must look the same whether the pointer rests on it or not. */
async function expectHoverChangesNothing(page: Page, button: Locator, where: string) {
  await page.mouse.move(0, 0)
  const looks = await button.screenshot({ animations: 'disabled' })
  await button.hover()
  const hovered = await button.screenshot({ animations: 'disabled' })
  expect.soft(await largestChange(page, looks, hovered), `${where} changes when hovered`).toBeLessThanOrEqual(NOISE)
  await page.mouse.move(0, 0)
}

test('hovering − or + on a quantity stepper leaves its border and corners whole', async ({ page, isMobile }) => {
  test.skip(isMobile, 'Touch screens have no hover')
  await page.goto('/p/nuoc-suoi-tinh-khiet')
  const quantity = page.getByRole('main').getByRole('group', { name: 'Số lượng' })
  await expectHoverChangesNothing(page, quantity.getByRole('button', { name: 'Giảm số lượng' }), '− at 1')
  await expectHoverInsideBorder(page, quantity, 'product page at 1')
  await quantity.getByRole('button', { name: 'Tăng số lượng' }).click()
  await expectHoverInsideBorder(page, quantity, 'product page at 2')

  await page.goto('/')
  const tile = page.getByRole('article').filter({ hasText: 'Nước suối tinh khiết' }).first()
  await tile.getByRole('button', { name: /^Thêm/ }).click()
  await expectHoverInsideBorder(page, tile.getByRole('group'), 'tile')
  // At 2, − can be pressed too, so the cart lines below are hovered on both buttons.
  const panel = page.getByRole('complementary', { name: 'Giỏ hàng' }).getByRole('group')
  await panel.getByRole('button', { name: 'Tăng số lượng' }).click()
  await expect(panel).toHaveText('2')
  await expectHoverInsideBorder(page, panel, 'cart panel')

  await page.getByRole('button', { name: 'Mở giỏ hàng, 2 món' }).click()
  const drawer = page.getByRole('dialog')
  // Wait for the drawer to finish sliding in, or the edges are measured where the stepper no longer is.
  await drawer.evaluate((el) => Promise.all(el.getAnimations({ subtree: true }).map((a) => a.finished)))
  await expectHoverInsideBorder(page, drawer.getByRole('group'), 'drawer')
  await page.keyboard.press('Escape')

  await page.goto('/cart')
  const cartLine = page.getByRole('main').getByRole('group')
  await expect(cartLine).toHaveText('2')
  await expectHoverInsideBorder(page, cartLine, 'cart page')

  // Nước dừa đóng hộp has 5 left, so a cart line of 5 can't go higher.
  await page.goto('/p/nuoc-dua-dong-hop')
  await expect(page.getByRole('button', { name: 'Mở giỏ hàng, 2 món' })).toBeAttached()
  const coconut = page.getByRole('main').getByRole('group', { name: 'Số lượng', exact: true })
  for (let i = 0; i < 4; i++) await coconut.getByRole('button', { name: 'Tăng số lượng' }).click()
  const added = answered(page)
  await page.getByRole('button', { name: /^Thêm vào giỏ/ }).click()
  await added
  await page.goto('/cart')
  const coconutLine = page.getByRole('group', { name: 'Số lượng Nước dừa đóng hộp' })
  await expect(coconutLine).toHaveText('5')
  const atLimit = coconutLine.getByRole('button', { name: 'Tăng số lượng' })
  await expect(atLimit).toHaveAttribute('aria-disabled', 'true')
  await expectHoverChangesNothing(page, atLimit, '+ at the stock limit')

  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/p/nuoc-suoi-tinh-khiet')
  await expectHoverInsideBorder(page, page.getByRole('group', { name: 'Số lượng' }), 'phone bottom bar')
})

test.describe('type-quantity: a quantity can be typed into every stepper', () => {
  const NAME = 'Nước suối tinh khiết'
  const SKU = 'nuoc-suoi-tinh-khiet-chai-500ml'
  const cartCount = (page: Page, count: number) => page.getByRole('button', { name: `Mở giỏ hàng, ${count} món` })
  const quantity = (page: Page) => page.getByRole('main').getByRole('textbox', { name: 'Số lượng', exact: true })

  /** Types 23 over the field's number the way a shopper does, then presses +, which must add to the typed number. */
  async function typeThenAddOne(page: Page, stepper: Locator) {
    const field = stepper.getByRole('textbox')
    await field.click()
    await page.keyboard.type('23')
    await expect(field).toHaveValue('23')
    await page.keyboard.press('Enter')
    await expect(field).toBeFocused()
    await stepper.getByRole('button', { name: 'Tăng số lượng' }).click()
    await expect(field).toHaveValue('24')
    await field.click()
    await page.keyboard.type('30')
    await stepper.getByRole('button', { name: 'Tăng số lượng' }).click()
    await expect(field).toHaveValue('31')
  }

  const CART_PLACES: [string, string, (page: Page) => Locator][] = [
    ['a tile', '/c/nuoc-uong', (page) => page.getByRole('article').filter({ hasText: NAME })],
    ['the cart page', '/cart', (page) => page.getByRole('main')],
    ['the cart panel', '/c/nuoc-uong', (page) => page.getByRole('complementary', { name: 'Giỏ hàng' })],
    ['the cart drawer', '/', (page) => page.getByRole('dialog')],
  ]
  for (const [name, path, place] of CART_PLACES) {
    test(`R1, R2, R3: typing replaces the number on ${name}, and + then adds one`, async ({ page, isMobile }) => {
      test.skip(isMobile && name === 'the cart panel', 'The cart panel is for desktop widths')
      await cartFor(page.context(), [{ sku: SKU, qty: 1 }])
      await page.goto(path)
      await expect(cartCount(page, 1)).toBeAttached()
      if (name === 'the cart drawer') await cartCount(page, 1).click()
      await typeThenAddOne(page, place(page).getByRole('group'))
    })
  }

  test('R1, R2, R3: typing replaces the number on the product page, and + then adds one', async ({ page }) => {
    await page.goto('/p/nuoc-suoi-tinh-khiet')
    await typeThenAddOne(page, page.getByRole('main').getByRole('group', { name: 'Số lượng', exact: true }))
  })

  test('R2: phones get the number keypad and no zoom, and letters and signs add nothing', async ({ page, isMobile }) => {
    await cartFor(page.context(), [{ sku: SKU, qty: 1 }])
    for (const path of ['/c/nuoc-uong', '/cart', '/p/nuoc-suoi-tinh-khiet']) {
      await page.goto(path)
      const field = page.getByRole('main').getByRole('textbox', { name: /^Số lượng/ }).first()
      await expect(field).toHaveAttribute('inputmode', 'numeric')
      // iPhones zoom in on a field whose text is smaller than 16 px.
      if (isMobile) expect(await field.evaluate((el) => parseFloat(getComputedStyle(el).fontSize)), path).toBeGreaterThanOrEqual(16)
    }
    await quantity(page).click()
    await page.keyboard.type('2a-,3')
    await expect(quantity(page)).toHaveValue('23')
  })

  test('R3: the cart changes once, on Enter or on Tab, and the product page’s price follows', async ({ page }) => {
    await cartFor(page.context(), [{ sku: SKU, qty: 1 }])
    await page.goto('/cart')
    await expect(cartCount(page, 1)).toBeAttached()
    let changes = 0
    page.on('request', (r) => r.headers()['next-action'] && changes++)
    const field = page.getByRole('main').getByRole('textbox')
    await field.click()
    await page.keyboard.type('23')
    await expect(cartCount(page, 1)).toBeAttached()
    expect(changes).toBe(0)
    await page.keyboard.press('Enter')
    await expect(cartCount(page, 23)).toBeAttached()
    await field.click()
    await page.keyboard.type('12')
    await page.keyboard.press('Tab')
    await expect(cartCount(page, 12)).toBeAttached()
    expect(changes).toBe(2)

    await page.goto('/p/nuoc-suoi-tinh-khiet')
    await quantity(page).click()
    await page.keyboard.type('23')
    await page.keyboard.press('Enter')
    await expect(page.getByRole('button', { name: /^Thêm vào giỏ · 115\.000/ })).toBeVisible()
  })

  for (const button of [/^Thêm vào giỏ/, 'Mua ngay']) {
    test(`R4: ${button} takes a number typed just before`, async ({ page }) => {
      await page.goto('/p/nuoc-suoi-tinh-khiet')
      await expect(cartCount(page, 0)).toBeAttached()
      await quantity(page).click()
      await page.keyboard.type('23')
      await page.getByRole('button', { name: button }).click()
      if (button === 'Mua ngay') await expect(page).toHaveURL(/\/checkout$/)
      else await expect(page.getByRole('dialog').getByRole('textbox')).toHaveValue('23')
      // The header is out of reach behind the open drawer, so its button is found by its label.
      await expect(page.getByLabel('Mở giỏ hàng, 23 món').first()).toBeAttached()
    })
  }

  test('R8: Tab goes −, field, + with a ring on each, and Escape closes the drawer and drops what was typed', async ({ page }) => {
    await cartFor(page.context(), [{ sku: SKU, qty: 2 }])
    await page.goto('/')
    await cartCount(page, 2).click()
    const stepper = page.getByRole('dialog').getByRole('group')
    await tabTo(page, stepper.getByRole('button', { name: 'Giảm số lượng' }))
    for (const next of [stepper.getByRole('textbox'), stepper.getByRole('button', { name: 'Tăng số lượng' })]) {
      await page.keyboard.press('Tab')
      await expect(next).toBeFocused()
      await expect(next).toHaveCSS('outline-style', 'solid')
    }
    await page.keyboard.press('Shift+Tab')
    await page.keyboard.type('23')
    await expect(stepper.getByRole('textbox')).toHaveValue('23')
    await page.keyboard.press('Escape')
    await expect(page.getByRole('dialog')).toHaveCount(0)
    await cartCount(page, 2).click()
    await expect(stepper.getByRole('textbox')).toHaveValue('2')
  })
})
