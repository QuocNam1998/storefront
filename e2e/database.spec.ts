import { expect, test, type Locator, type Page } from '@playwright/test'
import { resetDatabase, sql, updatePack, updateProduct } from './db'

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
    await page.getByRole('button', { name: `Thêm ${NAME} vào giỏ` }).click()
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
      await page.getByRole('button', { name: `Thêm ${NAME} vào giỏ` }).click()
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
