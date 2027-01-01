import { expect, test, type Locator, type Page } from '@playwright/test'
import { expectAccessibleAtBothWidths } from './accessible'
import { signIn } from './admin'
import { cartFor, releaseThreeProducts, resetDatabase, sql, updatePack, updateProduct } from './db'
import { answered, fillCheckout, placeOrder, productInfo, productInfoRows } from './shopper'

// Every test here changes the database, so each starts from the starting catalog.
test.beforeEach(resetDatabase)

const tile = (page: Page, name: string) => page.getByRole('article').filter({ has: page.getByRole('heading', { name, exact: true }) })
const packChoice = (page: Page) => page.getByRole('radiogroup', { name: 'Chọn loại' })

/** Adds a product with one pack of 6.000 ₫ to a subcategory, at the end of the popularity order. */
async function addProduct(subcategorySlug: string, name: string, slug: string) {
  const [product] = await sql<{ id: number }[]>`
    insert into products (category_id, name, slug, description, position)
    select id, ${name}, ${slug}, 'Mô tả thử.', 25 from categories where slug = ${subcategorySlug}
    returning id`
  await sql`
    insert into product_variants (product_id, sku, pack_size, pack_unit, label, price, stock, position)
    values (${product.id}, ${`${slug}-chai-1l`}, 1000, 'ml', 'Chai 1 L', 6000, 100, 1)`
}

test.describe('R4: pages show what the database holds on the next load', () => {
  test('a new price shows on the product page and in search', async ({ page }) => {
    await updatePack('nuoc-suoi-tinh-khiet-chai-500ml', { price: 6000 })
    await page.goto('/p/nuoc-suoi-tinh-khiet')
    await expect(page.getByRole('main')).toContainText(/6\.000\s₫\s*\/\s*Chai 500 ml/)
    await page.goto('/search?q=nuoc%20suoi')
    await expect(tile(page, 'Nước suối tinh khiết')).toContainText('6.000 ₫')
  })

  test('a stock of 0 shows Hết hàng on the home tile and disables its add button', async ({ page }) => {
    await updatePack('nuoc-suoi-tinh-khiet-chai-500ml', { stock: 0 })
    await page.goto('/')
    await expect(tile(page, 'Nước suối tinh khiết')).toContainText('Hết hàng')
    await expect(page.getByRole('button', { name: 'Thêm Nước suối tinh khiết vào giỏ' })).toBeDisabled()
  })

  test('a renamed category shows in the category links and on its page', async ({ page }) => {
    await sql`update categories set name = 'Đồ uống' where slug = 'nuoc-uong'`
    await page.goto('/c/nuoc-uong')
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Đồ uống')
    await expect(page.getByRole('navigation', { name: 'Danh mục' })).toContainText('Đồ uống')
    await expect(page.getByRole('contentinfo')).toContainText('Đồ uống')
  })

  test('a 25th product shows on its category, in search and on its own page', async ({ page }) => {
    await addProduct('nuoc-suoi', 'Nước suối thử nghiệm', 'nuoc-suoi-thu-nghiem')
    await page.goto('/c/nuoc-uong')
    await expect(tile(page, 'Nước suối thử nghiệm')).toBeVisible()
    await page.goto('/search?q=thu%20nghiem')
    await expect(tile(page, 'Nước suối thử nghiệm')).toBeVisible()
    await page.goto('/p/nuoc-suoi-thu-nghiem')
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Nước suối thử nghiệm')
    await expect(page.getByRole('main')).toContainText(/6\.000\s₫\s*\/\s*Chai 1 L/)
  })
})

test.describe('R5: each pack has its own stock', () => {
  for (const [stock, note] of [
    [11, null],
    [10, 'Sắp hết hàng'],
    [1, 'Sắp hết hàng'],
  ] as const) {
    test(`a first pack with ${stock} left shows ${note ?? 'no stock note'} on its tile`, async ({ page }) => {
      await updatePack('nuoc-suoi-tinh-khiet-chai-500ml', { stock })
      await page.goto('/')
      const t = tile(page, 'Nước suối tinh khiết')
      for (const text of ['Sắp hết hàng', 'Hết hàng']) {
        if (text === note) await expect(t).toContainText(text)
        else await expect(t).not.toContainText(text)
      }
      await expect(page.getByRole('button', { name: 'Thêm Nước suối tinh khiết vào giỏ' })).toBeEnabled()
    })
  }

  test('a bigger pack in stock can be chosen and added while the first is sold out', async ({ page }) => {
    await updatePack('nuoc-suoi-tinh-khiet-chai-500ml', { stock: 0 })
    await updatePack('nuoc-suoi-tinh-khiet-thung-24-chai', { stock: 50 })
    await page.goto('/p/nuoc-suoi-tinh-khiet')
    // The product's own column, without the similar products below it, which have stock notes of their own.
    const details = page.getByRole('main').locator('div').filter({ has: page.getByRole('heading', { level: 1 }) }).last()
    await expect(details).toContainText('Hết hàng')
    await packChoice(page).getByRole('radio', { name: /Thùng 24 chai/ }).click()
    await expect(details).not.toContainText('Hết hàng')
    await expect(details).not.toContainText('Sắp hết hàng')
    await details.getByRole('button', { name: /Thêm vào giỏ/ }).click()
    // Adding opens the cart drawer.
    await expect(page.getByRole('dialog', { name: 'Giỏ hàng' })).toContainText('Thùng 24 chai')
  })
})

test.describe('R24: categories the store has no style for', () => {
  const placeholder = (page: Page, name: string) => tile(page, name).locator('[aria-hidden="true"]').first()
  let problems: string[]
  test.beforeEach(({ page }) => {
    problems = []
    page.on('console', (m) => {
      if (m.type() === 'error' || m.type() === 'warning') problems.push(m.text())
    })
  })

  test('a new subcategory keeps its category color with the generic icon', async ({ page }) => {
    await sql`insert into categories (parent_id, name, slug, position) select id, 'Nước tăng lực', 'nuoc-tang-luc', 5 from categories where slug = 'nuoc-uong'`
    await addProduct('nuoc-tang-luc', 'Nước tăng lực thử', 'nuoc-tang-luc-thu')
    await page.goto('/c/nuoc-uong')
    await expect(page.getByRole('toolbar', { name: 'Loại sản phẩm' })).toContainText('Nước tăng lực')
    await expect(placeholder(page, 'Nước tăng lực thử')).toHaveClass(/bg-tint-drinks/)
    await expect(placeholder(page, 'Nước tăng lực thử').locator('svg')).toHaveClass(/lucide-package/)
    await expect(placeholder(page, 'Nước suối tinh khiết')).toHaveClass(/bg-tint-drinks/)
    await expect(placeholder(page, 'Nước suối tinh khiết').locator('svg')).toHaveClass(/lucide-droplet/)
    expect(problems).toEqual([])
  })

  test('a new category gets the neutral color and the generic icon', async ({ page }) => {
    await sql`insert into categories (parent_id, name, slug, position) values (null, 'Đồ đông lạnh', 'do-dong-lanh', 4)`
    await sql`insert into categories (parent_id, name, slug, position) select id, 'Kem', 'kem', 1 from categories where slug = 'do-dong-lanh'`
    await addProduct('kem', 'Kem thử', 'kem-thu')
    await page.goto('/c/do-dong-lanh')
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Đồ đông lạnh')
    await expect(placeholder(page, 'Kem thử')).toHaveClass(/bg-mist/)
    await expect(placeholder(page, 'Kem thử').locator('svg')).toHaveClass(/lucide-package/)
    expect(problems).toEqual([])
  })
})

test.describe('R25 and R26: only packs for sale show', () => {
  test('an inactive pack leaves the pack choice and the deals', async ({ page }) => {
    await updatePack('nuoc-suoi-tinh-khiet-thung-24-chai', { is_active: false })
    await page.goto('/p/nuoc-suoi-tinh-khiet')
    await expect(packChoice(page).getByRole('radio')).toHaveText([/^Chai 500 ml/, /^Lốc 6 chai/])
    await page.goto('/deals')
    await expect(page.getByRole('heading', { level: 3, name: 'Hạt điều rang muối' })).toBeVisible()
    await expect(page.getByRole('heading', { level: 3, name: 'Nước suối tinh khiết' })).toHaveCount(0)
  })

  test('a product with no pack for sale is nowhere in the store and its page is not found', async ({ page }) => {
    await sql`update product_variants set is_active = false where product_id = (select id from products where slug = 'nuoc-suoi-tinh-khiet')`
    for (const path of ['/', '/c/nuoc-uong', '/search?q=nuoc%20suoi']) {
      await page.goto(path)
      await expect(page.getByRole('heading', { level: 3 }).first()).toBeVisible()
      await expect(page.getByRole('heading', { level: 3, name: 'Nước suối tinh khiết' })).toHaveCount(0)
    }
    expect((await page.goto('/p/nuoc-suoi-tinh-khiet'))?.status()).toBe(404)
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Không tìm thấy trang')
  })

  test('a pack sold by weight is not offered', async ({ page }) => {
    await updatePack('nuoc-suoi-tinh-khiet-loc-6-chai', { sold_by: 'weight' })
    await page.goto('/p/nuoc-suoi-tinh-khiet')
    await expect(packChoice(page).getByRole('radio')).toHaveText([/^Chai 500 ml/, /^Thùng 24 chai/])
  })
})

test('R27: brand, barcode and attributes change nothing a shopper sees', async ({ page }) => {
  const seen = async () => {
    await page.goto('/p/nuoc-suoi-tinh-khiet')
    const product = await page.getByRole('main').innerText()
    await page.goto('/')
    return [product, await tile(page, 'Nước suối tinh khiết').innerText()]
  }
  const before = await seen()
  await updateProduct('nuoc-suoi-tinh-khiet', { brand: 'Lavie' })
  await sql`update products set attributes = ${sql.json({ origin: 'Đà Lạt' })} where slug = 'nuoc-suoi-tinh-khiet'`
  await updatePack('nuoc-suoi-tinh-khiet-chai-500ml', { barcode: '8934588012112' })
  await sql`update product_variants set attributes = ${sql.json({ organic: true })} where sku = 'nuoc-suoi-tinh-khiet-chai-500ml'`
  expect(await seen()).toEqual(before)
})

test.describe('product-details: origin and storage text from the database', () => {
  test('R1, R4: they show on the next load, and Quy cách follows the chosen pack', async ({ page }) => {
    await updateProduct('nuoc-suoi-tinh-khiet', { origin: 'Đà Lạt', storage: 'Nơi khô ráo, thoáng mát' })
    await page.goto('/p/nuoc-suoi-tinh-khiet')
    await packChoice(page).getByRole('radio', { name: /Lốc 6 chai/ }).click()
    await expect.poll(() => productInfoRows(page)).toEqual([
      ['Xuất xứ', 'Đà Lạt'],
      ['Quy cách', 'Lốc 6 chai'],
      ['Bảo quản', 'Nơi khô ráo, thoáng mát'],
    ])
    await packChoice(page).getByRole('radio', { name: /Thùng 24 chai/ }).click()
    await expect.poll(() => productInfoRows(page)).toEqual([
      ['Xuất xứ', 'Đà Lạt'],
      ['Quy cách', 'Thùng 24 chai'],
      ['Bảo quản', 'Nơi khô ráo, thoáng mát'],
    ])
  })

  test('R3: an origin with no storage text shows Xuất xứ and Quy cách, and no Bảo quản row', async ({ page }) => {
    await updateProduct('nuoc-suoi-tinh-khiet', { origin: 'Đà Lạt' })
    await page.goto('/p/nuoc-suoi-tinh-khiet')
    expect(await productInfoRows(page)).toEqual([
      ['Xuất xứ', 'Đà Lạt'],
      ['Quy cách', 'Chai 500 ml'],
    ])
  })

  test('R5: with all three rows the product page fits and passes the accessibility checks at both widths', async ({ page }) => {
    await updateProduct('nuoc-ep-cam', { origin: 'Tiền Giang' })
    await page.goto('/p/nuoc-ep-cam')
    await expect(productInfo(page).getByRole('row')).toHaveCount(3)
    await expectAccessibleAtBothWidths(page)
  })
})

test.describe('R20–R22: product images from the database', () => {
  // A 1 × 1 PNG, served by request routing, so no real image host is ever contacted.
  const PHOTO = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64')
  const NAME = 'Nước suối tinh khiết'
  const photo = (page: Page) => page.getByRole('img', { name: NAME })
  const placeholder = (scope: Locator) => scope.locator('[aria-hidden="true"].bg-tint-drinks').first()

  test('R20: a photo on the site shows on the product page, its tile and its cart line, and the placeholder comes back when emptied', async ({ page }) => {
    await page.route('**/photos/nuoc-suoi.png', (route) => route.fulfill({ contentType: 'image/png', body: PHOTO }))
    await updateProduct('nuoc-suoi-tinh-khiet', { image_url: '/photos/nuoc-suoi.png' })
    await page.goto('/p/nuoc-suoi-tinh-khiet')
    await expect(page.getByRole('main').getByRole('img', { name: NAME })).toBeVisible()
    await page.goto('/')
    await expect(tile(page, NAME).getByRole('img', { name: NAME })).toBeVisible()
    const answer = answered(page)
    await page.getByRole('button', { name: `Thêm ${NAME} vào giỏ` }).click()
    await answer
    await page.goto('/cart')
    await expect(page.getByRole('main').getByRole('img', { name: NAME })).toBeVisible()

    await updateProduct('nuoc-suoi-tinh-khiet', { image_url: null })
    await page.goto('/p/nuoc-suoi-tinh-khiet')
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(NAME)
    await expect(photo(page)).toHaveCount(0)
    await expect(placeholder(page.getByRole('main'))).toBeVisible()
  })

  test('R21: a photo on a host not on the trusted list shows the placeholder and is never requested', async ({ page }) => {
    const requested: string[] = []
    await page.route('https://anh.example.com/**', (route) => {
      requested.push(route.request().url())
      return route.abort()
    })
    await updateProduct('nuoc-suoi-tinh-khiet', { image_url: 'https://anh.example.com/nuoc-suoi.png' })
    await page.goto('/p/nuoc-suoi-tinh-khiet')
    await expect(placeholder(page.getByRole('main'))).toBeVisible()
    await page.goto('/')
    await expect(placeholder(tile(page, NAME))).toBeVisible()
    await expect(photo(page)).toHaveCount(0)
    expect(requested).toEqual([])
  })

  for (const [failure, fail] of [
    ['answers 404', async () => {}],
    ['can’t be reached', (page: Page) => page.route('**/photos/khong-co.png', (route) => route.abort())],
  ] as const) {
    test(`R22: a photo whose address ${failure} shows the placeholder at the photo's size everywhere`, async ({ page }) => {
      const problems: string[] = []
      page.on('console', (m) => {
        // The browser's own report of the failed image request is allowed.
        if ((m.type() === 'error' || m.type() === 'warning') && !m.text().startsWith('Failed to load resource')) problems.push(m.text())
      })
      await fail(page)
      await updateProduct('nuoc-suoi-tinh-khiet', { image_url: '/photos/khong-co.png' })

      await page.goto('/')
      const box = await placeholder(tile(page, NAME)).boundingBox()
      const neighbour = await tile(page, 'Nước khoáng thiên nhiên').locator('[aria-hidden="true"]').first().boundingBox()
      expect(box?.width).toBeCloseTo(neighbour?.width ?? 0, 0)
      expect(box?.height).toBeCloseTo(neighbour?.height ?? 0, 0)
      const answer = answered(page)
      await page.getByRole('button', { name: `Thêm ${NAME} vào giỏ` }).click()
      await answer
      await page.getByRole('button', { name: 'Mở giỏ hàng, 1 món' }).first().click()
      const drawer = page.getByRole('dialog', { name: 'Giỏ hàng' })
      await expect(placeholder(drawer)).toBeVisible()
      await expect(drawer.getByRole('img')).toHaveCount(0)

      for (const path of ['/p/nuoc-suoi-tinh-khiet', '/cart']) {
        await page.goto(path)
        await expect(placeholder(page.getByRole('main'))).toBeVisible()
      }
      await expect(photo(page)).toHaveCount(0)
      expect(problems).toEqual([])
    })
  }
})

test.describe('R8, R9, R16, R25: the cart is kept on the server', () => {
  const NAME = 'Nước suối tinh khiết'
  const cartButton = (page: Page, count: number) => page.getByRole('banner').getByRole('button', { name: `Mở giỏ hàng, ${count} món` })
  /** The pack ids and quantities the server holds for this browser's shopper. */
  async function serverCart(page: Page) {
    const shopper = (await page.context().cookies()).find((c) => c.name === 'thy-shopper')?.value ?? ''
    return sql<{ sku: string; qty: number }[]>`
      select v.sku, c.qty from cart_items c join product_variants v on v.id = c.variant_id where c.shopper_id = ${shopper}`
  }

  test('R8: a cart survives closing the browser, another browser starts empty, and a deleted product leaves it', async ({ browser }) => {
    const context = await browser.newContext()
    const page = await context.newPage()
    await page.goto('/')
    await expect(cartButton(page, 0)).toBeVisible()
    const answer = answered(page)
    await page.getByRole('button', { name: `Thêm ${NAME} vào giỏ` }).click()
    await answer
    await page.close()

    const reopened = await context.newPage()
    await reopened.goto('/')
    await expect(cartButton(reopened, 1)).toBeVisible()

    const other = await (await browser.newContext()).newPage()
    await other.goto('/')
    await expect(cartButton(other, 0)).toBeVisible()

    await sql`delete from products where slug = 'nuoc-suoi-tinh-khiet'`
    await reopened.goto('/cart')
    await expect(reopened.getByRole('main')).toContainText('Giỏ hàng đang trống.')
    await context.close()
  })

  test('R9: a cart saved by the previous store moves to the server once, and leaves the browser', async ({ page }) => {
    await page.goto('/')
    await page.evaluate(() =>
      localStorage.setItem(
        'thy-store.cart',
        JSON.stringify([
          { key: 'p09|chai-500ml', productId: 'p09', packId: 'chai-500ml', qty: 3 },
          { key: 'p77|goi', productId: 'p77', packId: 'goi', qty: 1 },
        ]),
      ),
    )
    await page.reload()
    await expect(cartButton(page, 3)).toBeVisible()
    expect(await page.evaluate(() => localStorage.getItem('thy-store.cart'))).toBeNull()
    expect(await serverCart(page)).toEqual([{ sku: 'nuoc-suoi-tinh-khiet-chai-500ml', qty: 3 }])
    await page.reload()
    await expect(cartButton(page, 3)).toBeVisible()
    expect(await serverCart(page)).toEqual([{ sku: 'nuoc-suoi-tinh-khiet-chai-500ml', qty: 3 }])
  })

  test('R9: a moved line is cut to what is in stock', async ({ page }) => {
    await updatePack('nuoc-suoi-tinh-khiet-chai-500ml', { stock: 2 })
    await page.addInitScript(() => {
      if (!sessionStorage.getItem('moved')) {
        sessionStorage.setItem('moved', 'yes')
        localStorage.setItem('thy-store.cart', JSON.stringify([{ key: 'p09|chai-500ml', productId: 'p09', packId: 'chai-500ml', qty: 3 }]))
      }
    })
    await page.goto('/')
    await expect(cartButton(page, 2)).toBeVisible()
  })

  test('R16, R18: a change the server refuses goes back, with a message that keeps focus on the tile', async ({ page }) => {
    await page.goto('/')
    await expect(cartButton(page, 0)).toBeVisible()
    await page.route('**/*', (route) => (route.request().headers()['next-action'] ? route.abort() : route.continue()))
    const add = page.getByRole('button', { name: `Thêm ${NAME} vào giỏ` })
    await add.focus()
    await page.keyboard.press('Enter')
    const message = page.getByRole('status').filter({ hasText: 'Không cập nhật được giỏ hàng. Vui lòng thử lại.' })
    await expect(message).toBeVisible()
    await expect(add).toBeVisible()
    await expect(add).toBeFocused()
    await expect(cartButton(page, 0)).toBeVisible()
    await expectAccessibleAtBothWidths(page)
    await expect(message).toBeVisible()
    await expect(message).toHaveCount(0, { timeout: 7000 })
  })

  test('R16, R18: on a phone the message never covers the cart bar', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    await cartFor(page.context(), [{ sku: 'banh-quy-bo-hop-454g', qty: 1 }])
    await page.goto('/')
    const bar = page.getByRole('link', { name: /^Xem giỏ hàng, 1 món/ })
    await expect(bar).toBeVisible()
    await page.route('**/*', (route) => (route.request().headers()['next-action'] ? route.abort() : route.continue()))
    await page.getByRole('button', { name: `Thêm ${NAME} vào giỏ` }).click()
    const message = page.getByText('Không cập nhật được giỏ hàng. Vui lòng thử lại.')
    await expect(message).toBeVisible()
    const [m, b] = [await message.boundingBox(), await bar.boundingBox()]
    expect(m && b && m.y + m.height <= b.y).toBe(true)
    expect(await page.locator('html').evaluate((html) => html.scrollWidth <= html.clientWidth)).toBe(true)
  })

  test('R25: a pack no longer for sale leaves the cart', async ({ page }) => {
    await cartFor(page.context(), [
      { sku: 'nuoc-suoi-tinh-khiet-chai-500ml', qty: 1 },
      { sku: 'nuoc-suoi-tinh-khiet-thung-24-chai', qty: 1 },
    ])
    await updatePack('nuoc-suoi-tinh-khiet-thung-24-chai', { is_active: false })
    await page.goto('/cart')
    await expect(page.getByRole('main').getByRole('listitem')).toHaveCount(1)
    await expect(page.getByRole('main')).toContainText('Chai 500 ml')
    await expect(page.getByRole('main')).not.toContainText('Thùng 24 chai')
  })
})

test.describe('R6: a cart line never holds more than the pack has', () => {
  const NAME = 'Nước suối tinh khiết'
  const LIMIT = 'Đã đạt số lượng còn trong kho'

  test('a tile stops at what is left, says so and keeps focus, while another pack still adds', async ({ page }) => {
    await updatePack('nuoc-suoi-tinh-khiet-chai-500ml', { stock: 5 })
    await page.goto('/')
    await expect(page.getByRole('banner').getByRole('button', { name: /Mở giỏ hàng, 0 món/ })).toBeVisible()
    await page.getByRole('button', { name: `Thêm ${NAME} vào giỏ` }).focus()
    await page.keyboard.press('Enter')
    const stepper = tile(page, NAME).getByRole('group', { name: `Số lượng ${NAME}` })
    const more = stepper.getByRole('button', { name: 'Tăng số lượng' })
    for (let i = 0; i < 4; i++) {
      await more.focus()
      await page.keyboard.press('Enter')
    }
    await expect(stepper).toContainText('5')
    await expect(more).toBeDisabled()
    const note = tile(page, NAME).getByText(LIMIT)
    await expect(note).toBeVisible()
    await expect(note).toHaveAttribute('aria-live', 'polite')
    expect(await stepper.evaluate((el) => el.contains(document.activeElement))).toBe(true)
    await expectAccessibleAtBothWidths(page)

    await page.goto('/p/nuoc-suoi-tinh-khiet')
    const details = page.getByRole('main').locator('div').filter({ has: page.getByRole('heading', { level: 1 }) }).last()
    await expect(details.getByText(LIMIT)).toBeVisible()
    await expect(details.getByRole('button', { name: /Thêm vào giỏ/ })).toBeDisabled()
    await expect(details.getByRole('button', { name: 'Mua ngay' })).toBeDisabled()
    await packChoice(page).getByRole('radio', { name: /Lốc 6 chai/ }).click()
    await expect(details.getByText(LIMIT)).toHaveCount(0)
    await details.getByRole('button', { name: /Thêm vào giỏ/ }).click()
    await expect(page.getByRole('dialog', { name: 'Giỏ hàng' })).toContainText('Lốc 6 chai')
  })

  test('the product page’s quantity goes no higher than what is left after the cart', async ({ page }) => {
    await updatePack('nuoc-suoi-tinh-khiet-chai-500ml', { stock: 5 })
    await cartFor(page.context(), [{ sku: 'nuoc-suoi-tinh-khiet-chai-500ml', qty: 3 }])
    await page.goto('/p/nuoc-suoi-tinh-khiet')
    await expect(page.getByRole('banner').getByRole('button', { name: /Mở giỏ hàng, 3 món/ })).toBeVisible()
    const quantity = page.getByRole('group', { name: 'Số lượng', exact: true })
    const more = quantity.getByRole('button', { name: 'Tăng số lượng' })
    await more.click()
    await expect(quantity).toContainText('2')
    await expect(more).toBeDisabled()
    await expect(page.getByRole('main').getByRole('button', { name: /Thêm vào giỏ · 10\.000/ })).toBeEnabled()
  })

  test('the cart drawer, panel and page say so too, and a line goes past 99 with plenty left (type-quantity R11)', async ({ page }) => {
    await updatePack('nuoc-suoi-tinh-khiet-chai-500ml', { stock: 2 })
    await updatePack('banh-quy-bo-hop-454g', { stock: 500 })
    await cartFor(page.context(), [
      { sku: 'nuoc-suoi-tinh-khiet-chai-500ml', qty: 2 },
      { sku: 'banh-quy-bo-hop-454g', qty: 98 },
    ])
    await page.goto('/')
    await expect(page.getByRole('complementary', { name: 'Giỏ hàng' }).getByText(LIMIT)).toHaveCount(1)
    await page.getByRole('banner').getByRole('button', { name: /Mở giỏ hàng/ }).click()
    const drawer = page.getByRole('dialog', { name: 'Giỏ hàng' })
    await expect(drawer.getByText(LIMIT)).toHaveCount(1)
    // Wait for the drawer to finish sliding in, or its half-faded text fails the contrast check.
    await drawer.evaluate((el) => Promise.all(el.getAnimations({ subtree: true }).map((a) => a.finished)))
    await expectAccessibleAtBothWidths(page)
    await page.goto('/cart')
    const main = page.getByRole('main')
    await expect(main.getByText(LIMIT)).toHaveCount(1)
    await expectAccessibleAtBothWidths(page)
    await expect(main.getByRole('group', { name: `Số lượng ${NAME}` }).getByRole('button', { name: 'Tăng số lượng' })).toBeDisabled()
    const biscuits = main.getByRole('group', { name: 'Số lượng Bánh quy bơ' })
    await biscuits.getByRole('button', { name: 'Tăng số lượng' }).click()
    await biscuits.getByRole('button', { name: 'Tăng số lượng' }).click()
    await expect(biscuits).toContainText('100')
    await expect(biscuits.getByRole('button', { name: 'Tăng số lượng' })).toBeEnabled()
    await expect(main.getByText(LIMIT)).toHaveCount(1)
  })
})

test.describe('type-quantity: typed quantities and the stock left', () => {
  const NAME = 'Nước suối tinh khiết'
  const SKU = 'nuoc-suoi-tinh-khiet-chai-500ml'
  const LIMIT = 'Đã đạt số lượng còn trong kho'
  const details = (page: Page) => page.getByRole('main').locator('div').filter({ has: page.getByRole('heading', { level: 1 }) }).last()
  const line = (page: Page) => page.getByRole('main').getByRole('listitem')
  const places: [string, string, (page: Page) => Locator][] = [
    ['cart line', '/cart', line],
    ['tile', '/c/nuoc-uong', (page) => tile(page, NAME)],
  ]

  async function typeInto(page: Page, place: Locator, text: string) {
    await place.getByRole('textbox').click()
    await page.keyboard.type(text)
  }

  for (const [name, path, place] of places) {
    test(`R5: on a ${name}, a number above stock drops to it and says so, and − then takes one off`, async ({ page }) => {
      await updatePack(SKU, { stock: 5 })
      await cartFor(page.context(), [{ sku: SKU, qty: 1 }])
      await page.goto(path)
      const field = place(page).getByRole('textbox')
      await expect(field).toHaveValue('1')
      await typeInto(page, place(page), '20')
      await page.keyboard.press('Enter')
      await expect(field).toHaveValue('5')
      await expect(place(page).getByText(LIMIT)).toBeVisible()
      await place(page).getByRole('button', { name: 'Giảm số lượng' }).click()
      await expect(field).toHaveValue('4')
      await expect(place(page).getByText(LIMIT)).toHaveCount(0)
      await typeInto(page, place(page), '20')
      await place(page).getByRole('button', { name: 'Giảm số lượng' }).click()
      await expect(field).toHaveValue('4')
    })

    test(`R5: on a ${name} of 8 with 5 left, − goes to 5 with the message, then to 4 without it`, async ({ page }) => {
      await updatePack(SKU, { stock: 5 })
      await cartFor(page.context(), [{ sku: SKU, qty: 8 }])
      await page.goto(path)
      const field = place(page).getByRole('textbox')
      await expect(field).toHaveValue('8')
      const less = place(page).getByRole('button', { name: 'Giảm số lượng' })
      await less.click()
      await expect(field).toHaveValue('5')
      await expect(place(page).getByText(LIMIT)).toBeVisible()
      await less.click()
      await expect(field).toHaveValue('4')
      await expect(place(page).getByText(LIMIT)).toHaveCount(0)
    })
  }

  test('R5: the product page lowers a typed number to what the cart can still take, and says so', async ({ page }) => {
    await updatePack(SKU, { stock: 5 })
    await page.goto('/p/nuoc-suoi-tinh-khiet')
    const field = details(page).getByRole('textbox')
    await typeInto(page, details(page), '20')
    await page.keyboard.press('Enter')
    await expect(field).toHaveValue('5')
    await expect(details(page).getByText(LIMIT)).toBeVisible()
    await details(page).getByRole('button', { name: 'Giảm số lượng' }).click()
    await expect(field).toHaveValue('4')
    await expect(details(page).getByText(LIMIT)).toHaveCount(0)
    await typeInto(page, details(page), '20')
    await details(page).getByRole('button', { name: 'Giảm số lượng' }).click()
    await expect(field).toHaveValue('4')

    await cartFor(page.context(), [{ sku: SKU, qty: 3 }])
    await page.goto('/p/nuoc-suoi-tinh-khiet')
    await expect(page.getByRole('banner').getByRole('button', { name: /Mở giỏ hàng, 3 món/ })).toBeVisible()
    await typeInto(page, details(page), '20')
    await page.keyboard.press('Enter')
    await expect(field).toHaveValue('2')
    await expect(details(page).getByText(LIMIT)).toBeVisible()
    // On a phone the stepper is fixed to the bottom of the screen, and the message goes with it, clear of the footer.
    await page.setViewportSize({ width: 390, height: 844 })
    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight))
    await expect(details(page).getByText(LIMIT)).toBeInViewport()
    const [footer, bar] = [await page.getByRole('contentinfo').boundingBox(), await page.locator('[data-bottom-bar]').boundingBox()]
    expect(footer && bar && footer.y + footer.height <= bar.y + 1).toBe(true)
    // The count is the store's stock, whatever the cart holds (R10).
    await expect(details(page).getByText('Sắp hết hàng · Còn 5 trong kho', { exact: true })).toBeVisible()
  })

  test('R7: a typed change the server refuses goes back and says so', async ({ page }) => {
    await cartFor(page.context(), [{ sku: SKU, qty: 1 }])
    await page.goto('/cart')
    const field = line(page).getByRole('textbox')
    await expect(field).toHaveValue('1')
    await page.route('**/*', (route) => (route.request().headers()['next-action'] ? route.abort() : route.continue()))
    await typeInto(page, line(page), '23')
    await page.keyboard.press('Enter')
    await expect(page.getByText('Không cập nhật được giỏ hàng. Vui lòng thử lại.')).toBeVisible()
    await expect(field).toHaveValue('1')
  })

  test('R9: a quantity of 12345 can be read in full and nothing scrolls sideways', async ({ page }) => {
    await updatePack(SKU, { stock: 20000 })
    await cartFor(page.context(), [{ sku: SKU, qty: 12345 }])
    for (const path of ['/c/nuoc-uong', '/cart', '/p/nuoc-suoi-tinh-khiet']) {
      await page.goto(path)
      const field = page.getByRole('main').getByRole('textbox', { name: /^Số lượng/ }).first()
      if (path.startsWith('/p/')) {
        await typeInto(page, details(page), '7000')
        await page.keyboard.press('Enter')
      } else await expect(field).toHaveValue('12345')
      expect(await field.evaluate((el) => el.scrollWidth <= el.clientWidth), path).toBe(true)
      await expectAccessibleAtBothWidths(page)
    }
    await page.getByRole('button', { name: /Thêm vào giỏ/ }).first().click()
    const drawer = page.getByRole('dialog')
    await expect(drawer.getByRole('textbox')).toHaveValue('19345')
    await drawer.evaluate((el) => Promise.all(el.getAnimations({ subtree: true }).map((a) => a.finished)))
    await expectAccessibleAtBothWidths(page)
  })

  test('R10: the product page always shows how many of the chosen pack are left', async ({ page }) => {
    await updatePack('nuoc-suoi-tinh-khiet-thung-24-chai', { stock: 50 })
    for (const [stock, text] of [
      [100, 'Còn 100 trong kho'],
      [10, 'Sắp hết hàng · Còn 10 trong kho'],
      [0, 'Hết hàng'],
    ] as const) {
      await updatePack(SKU, { stock })
      await page.goto('/p/nuoc-suoi-tinh-khiet')
      await expect(details(page).getByText(text, { exact: true })).toBeVisible()
    }
    await packChoice(page).getByRole('radio', { name: /Thùng 24 chai/ }).click()
    await expect(details(page).getByText('Còn 50 trong kho', { exact: true })).toBeVisible()
  })

  test('R11: 150 of a pack can be typed, kept, raised and ordered', async ({ page }) => {
    await updatePack(SKU, { stock: 500 })
    await page.goto('/p/nuoc-suoi-tinh-khiet')
    await expect(page.getByRole('banner').getByRole('button', { name: /Mở giỏ hàng, 0 món/ })).toBeVisible()
    await typeInto(page, details(page), '150')
    const added = answered(page)
    await details(page).getByRole('button', { name: /Thêm vào giỏ/ }).click()
    await added
    await page.goto('/cart')
    await expect(line(page).getByRole('textbox')).toHaveValue('150')
    const raised = answered(page)
    await line(page).getByRole('button', { name: 'Tăng số lượng' }).click()
    await raised
    await expect(line(page).getByRole('textbox')).toHaveValue('151')
    await page.goto('/checkout')
    await fillCheckout(page)
    await placeOrder(page)
    await expect(page).toHaveURL(/\/order\//)
    const [item] = await sql`select qty from order_items order by order_id desc limit 1`
    const [pack] = await sql`select stock from product_variants where sku = ${SKU}`
    expect([item.qty, pack.stock]).toEqual([151, 349])
  })
})

test.describe('R5, R7, R13, R25, R28, R29: orders are placed and read on the server', () => {
  const summary = (page: Page) => page.getByRole('complementary', { name: 'Tóm tắt đơn hàng' })
  async function stockOf(sku: string): Promise<number> {
    const [row] = await sql<{ stock: number }[]>`select stock from product_variants where sku = ${sku}`
    return row.stock
  }
  async function orderCount(): Promise<number> {
    const [row] = await sql<{ count: number }[]>`select count(*)::int as count from orders`
    return row.count
  }

  test('R5: ordering one Thùng 24 chai leaves 49, and Chai 500 ml keeps its own count', async ({ page }) => {
    await updatePack('nuoc-suoi-tinh-khiet-chai-500ml', { stock: 0 })
    await updatePack('nuoc-suoi-tinh-khiet-thung-24-chai', { stock: 50 })
    await cartFor(page.context(), [{ sku: 'nuoc-suoi-tinh-khiet-thung-24-chai', qty: 1 }])
    await page.goto('/checkout')
    await fillCheckout(page)
    await placeOrder(page)
    await expect(page).toHaveURL(/\/order\/[\w-]{22}$/)
    expect(await stockOf('nuoc-suoi-tinh-khiet-thung-24-chai')).toBe(49)
    expect(await stockOf('nuoc-suoi-tinh-khiet-chai-500ml')).toBe(0)
  })

  test('R7: a line short of stock stops the order, leaves the cart as it was and takes focus', async ({ page }) => {
    await cartFor(page.context(), [{ sku: 'nuoc-suoi-tinh-khiet-thung-24-chai', qty: 3 }])
    await updatePack('nuoc-suoi-tinh-khiet-thung-24-chai', { stock: 2 })
    await page.goto('/checkout')
    await fillCheckout(page)
    await placeOrder(page)
    await expect(page.getByText('Nước suối tinh khiết – Thùng 24 chai: chỉ còn 2')).toBeFocused()
    await expectAccessibleAtBothWidths(page)
    await expect(summary(page)).toContainText('3 × Nước suối tinh khiết')
    expect(await orderCount()).toBe(0)
    expect(await stockOf('nuoc-suoi-tinh-khiet-thung-24-chai')).toBe(2)
  })

  test('R25: a pack no longer for sale at checkout stops the order and takes focus', async ({ page }) => {
    await cartFor(page.context(), [
      { sku: 'nuoc-suoi-tinh-khiet-chai-500ml', qty: 1 },
      { sku: 'nuoc-suoi-tinh-khiet-thung-24-chai', qty: 1 },
    ])
    await page.goto('/checkout')
    await expect(summary(page)).toContainText('Thùng 24 chai')
    await updatePack('nuoc-suoi-tinh-khiet-thung-24-chai', { is_active: false })
    await fillCheckout(page)
    await placeOrder(page)
    await expect(page.getByText('Nước suối tinh khiết – Thùng 24 chai: không còn bán')).toBeFocused()
    await expectAccessibleAtBothWidths(page)
    await expect(summary(page)).not.toContainText('Thùng 24 chai')
    expect(await orderCount()).toBe(0)
  })

  test('R18, R29: a new price stops the order, shows the new totals with focus on the message, and the next press orders', async ({ page }) => {
    await cartFor(page.context(), [{ sku: 'nuoc-suoi-tinh-khiet-chai-500ml', qty: 1 }])
    await page.goto('/checkout')
    await expect(summary(page)).toContainText('5.000 ₫')
    await updatePack('nuoc-suoi-tinh-khiet-chai-500ml', { price: 6000 })
    await fillCheckout(page)
    await placeOrder(page)
    const message = page.getByText(/^Nước suối tinh khiết – Chai 500 ml: giá mới 6\.000\s₫ \(trước đây 5\.000\s₫\)$/)
    await expect(message).toBeFocused()
    await expect(summary(page).getByRole('definition').last()).toHaveText('26.000 ₫')
    expect(await orderCount()).toBe(0)
    await expectAccessibleAtBothWidths(page)

    await placeOrder(page)
    await expect(page).toHaveURL(/\/order\/[\w-]{22}$/)
    await expect(page.getByRole('main').getByRole('definition').last()).toHaveText('26.000 ₫')
  })

  test('R28: a confirmation keeps the name, pack and price it was ordered at', async ({ page }) => {
    await cartFor(page.context(), [{ sku: 'nuoc-suoi-tinh-khiet-chai-500ml', qty: 1 }])
    await page.goto('/checkout')
    await fillCheckout(page)
    await placeOrder(page)
    await expect(page).toHaveURL(/\/order\/[\w-]{22}$/)
    await updatePack('nuoc-suoi-tinh-khiet-chai-500ml', { price: 6000, is_active: false })
    await updateProduct('nuoc-suoi-tinh-khiet', { name: 'Nước suối mới' })
    await page.reload()
    const main = page.getByRole('main')
    await expect(main).toContainText('1 × Nước suối tinh khiết')
    await expect(main).toContainText('Chai 500 ml')
    await expect(main.getByRole('definition').first()).toHaveText('5.000 ₫')
  })

  test('R13: orders the old store saved in the browser are dropped, never sent, and their links are not found', async ({ page }) => {
    await page.addInitScript(() => {
      if (sessionStorage.getItem('seeded')) return
      sessionStorage.setItem('seeded', 'yes')
      localStorage.setItem('thy-store.orders', JSON.stringify({ 'THY-123456': { id: 'THY-123456', name: 'Nguyễn Thị Lan' } }))
    })
    await page.goto('/')
    await expect(page.getByRole('banner').getByRole('button', { name: /Mở giỏ hàng, 0 món/ })).toBeVisible()
    expect(await page.evaluate(() => [localStorage.getItem('thy-store.orders'), localStorage.getItem('thy-store.cart')])).toEqual([null, null])
    expect(await sql`select 1 from orders where number = 'THY-123456'`).toHaveLength(0)
    await page.goto('/order/THY-123456')
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Không tìm thấy đơn hàng')
  })
})

test.describe('three-product-store: the store once it sells three products', () => {
  // loading.spec.ts runs next and reads the starting catalog without resetting it.
  test.afterAll(resetDatabase)

  const PRODUCTS = [
    ['Soda chanh', 'nuoc-uong', 'Nước uống', 'soda-chanh'],
    ['Dừa tươi', 'trai-cay', 'Trái cây', 'dua-tuoi'],
    ['Hoa tươi', 'lam-vuon-nong-trai', 'Làm vườn & Nông trại', 'hoa-tuoi'],
  ] as const

  test('R1, R5, R6: home lists the three products and their categories, with no deals, and each category holds its product', async ({ page }) => {
    await releaseThreeProducts()
    await page.goto('/')
    await expect(page.getByRole('main')).toContainText('3 sản phẩm')
    await expect(page.getByRole('article').getByRole('heading')).toHaveText(PRODUCTS.map(([name]) => name))
    const links = page.getByRole('navigation', { name: 'Danh mục' }).getByRole('link')
    await expect(links).toHaveText([/^Tất cả/, ...PRODUCTS.map(([, , category]) => new RegExp(`^${category}`))])
    await expect(page.getByRole('link', { name: /ưu đãi/i })).toHaveCount(0)
    for (const [name, slug] of PRODUCTS) {
      await page.goto(`/c/${slug}`)
      await expect(page.getByRole('article').getByRole('heading')).toHaveText([name])
      await expect(page.getByRole('toolbar', { name: 'Loại sản phẩm' }).getByRole('button')).toHaveCount(1)
      await page.goto(`/search?q=${encodeURIComponent(name)}`)
      await expect(tile(page, name)).toBeVisible()
    }
  })

  test('R6: the first deal brings both deals links back', async ({ page }) => {
    await releaseThreeProducts()
    await updatePack('dua-tuoi-1-qua', { deal_price: 15000 })
    await page.goto('/')
    await expect(page.getByRole('link', { name: 'Xem ưu đãi' })).toBeVisible()
    await expect(page.getByRole('navigation', { name: 'Danh mục' }).getByRole('link', { name: /^Ưu đãi/ })).toBeVisible()
  })

  test('R1, R4: a cart keeps only what’s still sold, and all three products can be ordered together', async ({ page, context }) => {
    await cartFor(context, [{ sku: 'banh-quy-bo-hop-454g', qty: 1 }, { sku: 'soda-chanh-lon-330ml', qty: 1 }])
    await releaseThreeProducts()
    for (const [name, , , slug] of PRODUCTS.slice(1)) {
      await page.goto(`/p/${slug}`)
      const saved = answered(page)
      await page.getByRole('main').getByRole('button', { name: /^Thêm vào giỏ/ }).click()
      await saved
      await expect(page.getByRole('dialog', { name: 'Giỏ hàng' })).toContainText(name)
    }
    await page.goto('/cart')
    for (const [name] of PRODUCTS) await expect(page.getByRole('main')).toContainText(name)
    await expect(page.getByRole('main')).not.toContainText('Bánh quy bơ')
    await page.goto('/checkout')
    await fillCheckout(page)
    await placeOrder(page)
    await expect(page).toHaveURL(/\/order\//)
    for (const [name] of PRODUCTS) await expect(page.getByRole('main')).toContainText(name)
  })

  test('R10: similar products show only once the category has another product', async ({ page }) => {
    await releaseThreeProducts()
    const similar = page.getByRole('region', { name: 'Có thể bạn cũng thích' })
    await page.goto('/p/dua-tuoi')
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Dừa tươi')
    await expect(similar).toHaveCount(0)
    await addProduct('trai-cay-tuoi', 'Xoài thử', 'xoai-thu')
    await page.goto('/p/dua-tuoi')
    await expect(similar.getByRole('article')).toHaveCount(1)
  })

  test('R5, R9: a deleted product and category are not found, and the admin pages list only what’s left', async ({ page }) => {
    await releaseThreeProducts()
    for (const path of ['/c/do-an-vat', '/p/banh-quy-bo']) {
      expect((await page.goto(path))?.status(), path).toBe(404)
      await expect(page.getByRole('heading', { level: 1 })).toHaveText('Không tìm thấy trang')
    }
    await signIn(page, '/admin/categories')
    await expect(page.getByRole('main').getByRole('heading', { level: 2 })).toHaveText(PRODUCTS.map(([, , category]) => category))
    await page.goto('/admin/products')
    for (const [name] of PRODUCTS) await expect(page.getByRole('main').getByRole('link', { name })).toBeVisible()
    await expect(page.getByRole('main')).not.toContainText('Bánh quy bơ')
  })

  test('R8: the new categories have their own color and icon, and every page fits and passes the accessibility checks', async ({ page }) => {
    await releaseThreeProducts()
    await page.goto('/')
    const placeholder = (name: string) => tile(page, name).locator('[aria-hidden="true"]').first()
    await expect(placeholder('Dừa tươi')).toHaveClass(/bg-tint-fruit/)
    await expect(placeholder('Dừa tươi').locator('svg')).toHaveClass(/lucide-tree-palm/)
    await expect(placeholder('Hoa tươi')).toHaveClass(/bg-tint-garden/)
    await expect(placeholder('Hoa tươi').locator('svg')).toHaveClass(/lucide-flower/)
    for (const path of ['/', '/c/trai-cay', '/c/lam-vuon-nong-trai', '/p/dua-tuoi', '/p/hoa-tuoi']) {
      await page.goto(path)
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
      await expectAccessibleAtBothWidths(page)
    }
  })
})
