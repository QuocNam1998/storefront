import { expect, test, type Page } from '@playwright/test'
import { TEST_ADMIN_PASSWORD } from '../db/db.mjs'
import { expectAccessibleAtBothWidths } from './accessible'
import { ADMIN_PAGES, ADMIN_SIZES, choosePhoto, photoSection, sharp, signIn, storeLink, unsavedNotice } from './admin'
import { tabTo } from './keyboard'
import { ORDER, PAGES } from './seed'

// Nothing here changes the database: signing in and out only changes this browser's cookies.

const password = (page: Page) => page.getByLabel('Mật khẩu', { exact: true })
const signInButton = (page: Page) => page.getByRole('button', { name: 'Đăng nhập' })

test.describe('R1, R2, R3: signing in and out', () => {
  test('a page opened while signed out asks for the password, then opens', async ({ page }) => {
    await page.goto('/admin/orders')
    await expect(page).toHaveURL('/admin/sign-in?next=%2Fadmin%2Forders')
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Đăng nhập quản lý')
    await password(page).fill(TEST_ADMIN_PASSWORD)
    await signInButton(page).click()
    await expect(page).toHaveURL('/admin/orders')
    await page.goto('/admin')
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Đơn hàng')
  })

  test('signing in from the sign-in page itself, or with a next page outside the admin pages, opens /admin', async ({ page }) => {
    for (const next of ['', '?next=%2Fcart', '?next=https%3A%2F%2Fexample.com%2Fadmin', '?next=%2F%2Fexample.com', '?next=%2Fadmin%2Fsign-in']) {
      await page.context().clearCookies()
      await page.goto(`/admin/sign-in${next}`)
      await password(page).fill(TEST_ADMIN_PASSWORD)
      await signInButton(page).click()
      await expect(page, next).toHaveURL('/admin')
    }
  })

  test('a wrong password says so, empties the field, keeps focus in it and signs nothing in', async ({ page }) => {
    await page.goto('/admin/sign-in')
    await password(page).fill('sai-roi')
    await password(page).press('Enter')
    await expect(page.getByRole('status')).toHaveText('Sai mật khẩu.')
    await expect(password(page)).toHaveValue('')
    await expect(password(page)).toBeFocused()
    await expect(password(page)).toHaveAttribute('aria-invalid', 'true')
    expect((await page.context().cookies()).map((c) => c.name)).not.toContain('thy-admin')
    await expectAccessibleAtBothWidths(page, ADMIN_SIZES)
  })

  test('the right password keeps this browser signed in for 7 days, in new pages too', async ({ page }) => {
    const before = Date.now() / 1000
    await signIn(page)
    const cookie = (await page.context().cookies()).find((c) => c.name === 'thy-admin')
    expect(cookie).toMatchObject({ httpOnly: true, sameSite: 'Lax', path: '/admin' })
    expect(cookie?.expires).toBeGreaterThan(before + 7 * 24 * 3600 - 60)
    expect(cookie?.expires).toBeLessThan(before + 7 * 24 * 3600 + 60)
    const another = await page.context().newPage()
    await another.goto('/admin/orders')
    await expect(another.getByRole('heading', { level: 1 })).toHaveText('Đơn hàng')
  })

  test('Đăng xuất signs this browser out of every admin page', async ({ page }) => {
    await signIn(page)
    await page.getByRole('button', { name: 'Đăng xuất' }).click()
    await expect(page).toHaveURL('/admin/sign-in')
    await page.goto('/admin')
    await expect(page).toHaveURL(/\/admin\/sign-in\?next=%2Fadmin$/)
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Đăng nhập quản lý')
  })
})

test('R4: the server sends a signed-out browser to sign in from every admin page, whether it asks for the page or its data', async ({ request }) => {
  for (const path of ADMIN_PAGES) {
    for (const headers of [{}, { RSC: '1' }]) {
      const response = await request.get(path, { headers, maxRedirects: 0 })
      expect(response.status(), path).toBe(307)
      const location = new URL(response.headers().location, 'http://localhost')
      expect(location.pathname, path).toBe('/admin/sign-in')
      expect(location.searchParams.get('next'), path).toBe(path)
    }
  }
})

test('R5, R34, R35, R36: the sign-in page and every admin page tell search engines not to index them, fit both widths, pass axe and log nothing', async ({ page }) => {
  test.setTimeout(120_000)
  const problems: string[] = []
  page.on('console', (m) => {
    // The admin not found page answers 404 on purpose, and the browser reports that as an error.
    const own404 = m.text().startsWith('Failed to load resource') && m.text().includes('404') && m.location().url === page.url()
    if (['error', 'warning'].includes(m.type()) && !own404) problems.push(`${page.url()} ${m.type()}: ${m.text().slice(0, 200)}`)
  })
  const noindex = page.locator('head meta[name="robots"][content*="noindex"]')
  const check = async (path: string) => {
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
    await expect(noindex.first(), path).toBeAttached()
    await expectAccessibleAtBothWidths(page, ADMIN_SIZES)
  }
  await page.goto('/admin/sign-in', { waitUntil: 'networkidle' })
  await check('/admin/sign-in')
  await signIn(page)
  for (const path of ADMIN_PAGES) {
    await page.goto(path, { waitUntil: 'networkidle' })
    await check(path)
  }
  expect(problems).toEqual([])
})

test('R34: on a phone, each order in the list shows its number, time, name, phone, total and status', async ({ page }) => {
  await page.setViewportSize(ADMIN_SIZES[0])
  await signIn(page, '/admin/orders')
  const row = page.getByRole('main').getByRole('listitem').filter({ hasText: ORDER.number })
  for (const text of [ORDER.number, ORDER.name, ORDER.phone, 'Mới', /\d{2}\/\d{2}\/\d{4} \d{2}:\d{2}/, /[\d.]+\s₫/]) {
    await expect(row).toContainText(text)
  }
  // Nothing in the row is cut off at the side.
  const overflowing = await row.evaluate((li) => [...li.querySelectorAll('*')].filter((el) => el.getBoundingClientRect().right > window.innerWidth).length)
  expect(overflowing).toBe(0)
})

test('R5: no store page links to the admin pages', async ({ page }) => {
  for (const path of PAGES) {
    await page.goto(path)
    await expect(page.getByRole('heading', { level: 1 }).first()).toBeVisible()
    expect(await page.locator('a[href^="/admin"]').count(), path).toBe(0)
  }
})

test('R32: an unknown admin address or order shows the admin not found page, inside the admin frame', async ({ page }) => {
  await signIn(page)
  const paths = [
    '/admin/orders/THY-000000',
    '/admin/products/999999',
    '/admin/products/abc',
    '/admin/nonsense',
    // A pack of another product, a pack of no product, and a pack address that isn't a number.
    '/admin/products/9/packs/25',
    '/admin/products/999999/packs/new',
    '/admin/products/9/packs/abc',
    '/admin/categories/999999',
  ]
  for (const path of paths) {
    expect((await page.goto(path))?.status(), path).toBe(404)
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Không tìm thấy trang')
    await expect(page.getByRole('navigation', { name: 'Quản lý' })).toBeVisible()
    await page.getByRole('link', { name: 'Về trang quản lý' }).click()
    await expect(page).toHaveURL('/admin')
  }
})

// Other tests place orders while these run, so these look only for the order the database starts with.
test.describe('R1, R25, R26, R27, R33: the orders', () => {
  const filters = (page: Page) => page.getByRole('navigation', { name: 'Lọc theo trạng thái' })
  const row = (page: Page) => page.getByRole('listitem').filter({ hasText: ORDER.number })
  const TIME = /\d{2}\/\d{2}\/\d{4} \d{2}:\d{2}/

  test('/admin lists the open orders, with the starting order as Mới, and choosing it opens it', async ({ page }) => {
    await signIn(page)
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Đơn hàng')
    await expect(filters(page).getByRole('link', { name: 'Đang xử lý' })).toHaveAttribute('aria-current', 'true')
    for (const text of [ORDER.name, ORDER.phone, 'Mới', /198\.000\s₫/, TIME]) await expect(row(page)).toContainText(text)
    await row(page).getByRole('link', { name: ORDER.number }).click()
    await expect(page).toHaveURL(`/admin/orders/${ORDER.number}`)
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(`Đơn hàng ${ORDER.number}`)
  })

  test('an order’s page shows everything the shopper entered, each line, the totals, the time and the status', async ({ page }) => {
    await signIn(page, `/admin/orders/${ORDER.number}`)
    const customer = page.getByRole('region', { name: 'Khách hàng' })
    for (const text of [ORDER.name, ORDER.phone, ORDER.email, `${ORDER.street}, ${ORDER.ward}, ${ORDER.province}`, `Ghi chú: ${ORDER.note}`, 'Thanh toán khi nhận hàng (COD)']) {
      await expect(customer).toContainText(text)
    }
    const lines = page.getByRole('region', { name: 'Sản phẩm' })
    await expect(lines.getByRole('listitem')).toHaveText([/^2 × Bánh quy bơHộp 454 g · 89\.000\s₫178\.000\s₫$/])
    for (const text of [/Tạm tính178\.000\s₫/, /Phí giao hàng20\.000\s₫/, /Tổng cộng198\.000\s₫/]) await expect(lines).toContainText(text)
    await expect(page.getByText(/^Đặt lúc /)).toHaveText(TIME)
    await expect(page.getByRole('region', { name: 'Trạng thái' }).getByRole('heading')).toHaveText('Trạng thái Mới')
  })

  test('searching keeps the filter in the address, and a search that matches nothing says so', async ({ page }) => {
    await signIn(page, '/admin/orders?status=all')
    const search = page.getByRole('searchbox', { name: 'Tìm theo mã đơn hoặc số điện thoại' })
    await search.fill('THY-999999')
    await search.press('Enter')
    await expect(page).toHaveURL('/admin/orders?status=all&q=THY-999999')
    await expect(page.getByRole('main')).toContainText('Không có đơn hàng nào phù hợp.')
    await search.fill(ORDER.number.replace('THY-', ''))
    await search.press('Enter')
    await expect(row(page)).toBeVisible()
    await expect(page.getByRole('main').getByRole('listitem').filter({ hasText: /THY-/ })).toHaveCount(1)
    await expect(filters(page).getByRole('link', { name: 'Tất cả' })).toHaveAttribute('aria-current', 'true')
  })
})

test.describe('R6, R8, R22, R33: the products', () => {
  const rows = (page: Page) => page.getByRole('main').getByRole('listitem')
  const names = (page: Page) => rows(page).getByRole('link')
  const search = (page: Page) => page.getByRole('searchbox', { name: 'Tìm theo tên sản phẩm' })

  test('every product is listed in popularity order, each with its subcategory, pack count and stock, and opens', async ({ page }) => {
    await signIn(page, '/admin/products')
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Sản phẩm')
    await expect(names(page)).toHaveCount(24)
    await expect(names(page).first()).toHaveText('Khoai tây chiên vị tảo biển')
    await expect(names(page).nth(9)).toHaveText('Nước khoáng thiên nhiên')
    await expect(rows(page).nth(9)).toContainText('Nước suối · 2 gói · Tồn kho 200')
    await expect(names(page).last()).toHaveText('Nước mắm')
    await names(page).nth(9).click()
    await expect(page).toHaveURL('/admin/products/10')
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Nước khoáng thiên nhiên')
    await expect(page.getByLabel('Đường dẫn')).toHaveValue('nuoc-khoang-thien-nhien')
    await expect(page.getByLabel('Thứ tự phổ biến')).toHaveValue('10')
  })

  test('a search ignores accents and case, a category narrows the list, and a search with no match says so', async ({ page }) => {
    await signIn(page, '/admin/products')
    await search(page).fill('NUOC suoi')
    await search(page).press('Enter')
    await expect(page).toHaveURL('/admin/products?q=NUOC+suoi')
    await expect(names(page)).toHaveText(['Nước suối tinh khiết'])

    await page.goto('/admin/products')
    await page.getByRole('combobox', { name: 'Danh mục' }).click()
    await page.getByRole('option', { name: 'Nước uống', exact: true }).click()
    await expect(page).toHaveURL('/admin/products?category=nuoc-uong')
    await expect(names(page)).toHaveText([
      'Nước suối tinh khiết',
      'Nước khoáng thiên nhiên',
      'Nước khoáng có ga',
      'Soda chanh',
      'Nước ép cam',
      'Sữa đậu nành',
      'Trà xanh không đường',
      'Nước dừa đóng hộp',
    ])
    await page.getByRole('combobox', { name: 'Danh mục' }).click()
    await page.getByRole('option', { name: 'Trà', exact: true }).click()
    await expect(names(page)).toHaveText(['Trà xanh không đường'])

    await search(page).fill('xyz123')
    await search(page).press('Enter')
    await expect(page).toHaveURL('/admin/products?category=tra&q=xyz123')
    await expect(page.getByRole('main')).toContainText('Không có sản phẩm nào phù hợp.')
  })

  test('a new product’s slug follows its name until it’s typed, and its subcategory can only be a subcategory', async ({ page }) => {
    await signIn(page, '/admin/products/new')
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Thêm sản phẩm')
    await expect(page.getByLabel('Thứ tự phổ biến')).toHaveValue('25')
    await page.getByLabel('Tên sản phẩm').fill('Nước suối tinh khiết')
    await expect(page.getByLabel('Đường dẫn')).toHaveValue('nuoc-suoi-tinh-khiet')
    await page.getByLabel('Đường dẫn').fill('nuoc-suoi-moi')
    await page.getByLabel('Tên sản phẩm').fill('Nước suối')
    await expect(page.getByLabel('Đường dẫn')).toHaveValue('nuoc-suoi-moi')

    await page.getByRole('combobox', { name: 'Danh mục con' }).click()
    const options = page.getByRole('option')
    await expect(options).toHaveCount(12)
    for (const store of ['Đồ ăn vặt', 'Nước uống', 'Nhu yếu phẩm']) await expect(page.getByRole('option', { name: store, exact: true })).toHaveCount(0)
    await expect(options.first()).toHaveText('Snack & khoai tây chiên')
  })
})

test('admin-image-feature R1, R2, R3, R14: with no photo, then with one chosen but not saved, the photo section has every control at both widths and passes axe', async ({ page }) => {
  await signIn(page, '/admin/products/9')
  const section = photoSection(page)
  await expect(section.locator('[aria-hidden="true"].bg-tint-drinks')).toBeVisible()
  await expect(section.getByRole('button')).toHaveText(['Chọn ảnh'])
  await expectAccessibleAtBothWidths(page, ADMIN_SIZES)

  await choosePhoto(page, await sharp({ create: { width: 300, height: 200, channels: 3, background: '#2e7d32' } }).jpeg().toBuffer())
  await expect(section.getByRole('status')).toHaveText('Ảnh mới, chưa lưu.')
  for (const size of ADMIN_SIZES) {
    await page.setViewportSize(size)
    await expect(section.getByRole('img', { name: 'Nước suối tinh khiết' })).toBeVisible()
    for (const name of ['Đổi ảnh', 'Xóa ảnh']) await expect(section.getByRole('button', { name })).toBeInViewport()
  }
  await expectAccessibleAtBothWidths(page, ADMIN_SIZES)
})

test.describe('R10, R11: packs', () => {
  test('a product’s page lists its packs in their order with price and stock, and each opens its form', async ({ page }) => {
    await signIn(page, '/admin/products/9')
    const packs = page.getByRole('region', { name: 'Gói' })
    await expect(packs.getByRole('listitem').getByRole('link')).toHaveText(['Chai 500 ml', 'Lốc 6 chai', 'Thùng 24 chai'])
    await expect(packs.getByRole('listitem').nth(2)).toContainText('Giá 115.000 ₫ · Khuyến mãi 99.000 ₫ · Tồn kho 100')
    await expect(packs.getByText('Ngừng bán')).toHaveCount(0)
    await expect(packs.getByRole('button', { name: 'Lên Chai 500 ml' })).toHaveAttribute('aria-disabled', 'true')

    await packs.getByRole('link', { name: 'Thùng 24 chai' }).click()
    await expect(page).toHaveURL('/admin/products/9/packs/13')
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Thùng 24 chai')
    for (const [label, value] of [
      ['Kích cỡ', '12000'],
      ['Giá (₫)', '115000'],
      ['Giá khuyến mãi (₫, không bắt buộc)', '99000'],
      ['Tồn kho', '100'],
      ['Mã SKU', 'nuoc-suoi-tinh-khiet-thung-24-chai'],
    ]) {
      await expect(page.getByLabel(label, { exact: true })).toHaveValue(value)
    }
    await expect(page.getByRole('combobox', { name: 'Đơn vị' })).toHaveText('Mililít (ml)')
    await expect(page.getByRole('checkbox', { name: 'Đang bán trong cửa hàng' })).toBeChecked()
    await expect(page.getByRole('link', { name: 'Nước suối tinh khiết' })).toHaveAttribute('href', '/admin/products/9')
  })
})


test.describe('R20, R22: categories', () => {
  test('the 3 store categories and 12 subcategories are listed in order, each subcategory with its product count', async ({ page }) => {
    await signIn(page, '/admin/categories')
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Danh mục')
    const main = page.getByRole('main')
    await expect(main.getByRole('heading', { level: 2 })).toHaveText(['Đồ ăn vặt', 'Nước uống', 'Nhu yếu phẩm'])
    const drinks = main.getByRole('region', { name: 'Nước uống' })
    await expect(drinks.getByRole('listitem')).toHaveCount(4)
    await expect(drinks.getByRole('listitem')).toHaveText([/^Nước suối2 sản phẩm/, /^Nước có ga2 sản phẩm/, /^Nước ép & sữa3 sản phẩm/, /^Trà1 sản phẩm/])
    await expect(main.locator('li li')).toHaveCount(12)
    // Each delete control says what has to move first, since nothing in a fresh database is empty.
    await expect(drinks.getByText('Chuyển hoặc xóa 4 danh mục con trước khi xóa.')).toBeVisible()
    await expect(drinks.getByText('Chuyển 2 sản phẩm sang danh mục con khác trước khi xóa.')).toHaveCount(2)
    await expect(main.getByRole('button', { name: /^Xóa/ })).toHaveCount(0)
  })

  test('a subcategory’s form offers only store categories as its parent, and a store category’s form has no parent choice', async ({ page }) => {
    await signIn(page, '/admin/categories/11')
    await expect(page.getByLabel('Tên danh mục')).toHaveValue('Trà')
    await expect(page.getByRole('combobox', { name: 'Thuộc danh mục' })).toHaveText('Nước uống')
    await page.getByRole('combobox', { name: 'Thuộc danh mục' }).click()
    await expect(page.getByRole('option')).toHaveText(['Đồ ăn vặt', 'Nước uống', 'Nhu yếu phẩm'])
    await page.keyboard.press('Escape')

    await page.goto('/admin/categories/2')
    await expect(page.getByLabel('Tên danh mục')).toHaveValue('Nước uống')
    await expect(page.getByRole('combobox')).toHaveCount(0)

    await page.goto('/admin/categories/new?parent=nuoc-uong')
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Thêm danh mục con')
    await expect(page.getByRole('combobox', { name: 'Thuộc danh mục' })).toHaveText('Nước uống')
    await page.getByLabel('Tên danh mục').fill('Cà phê & ca cao')
    await expect(page.getByLabel('Đường dẫn')).toHaveValue('ca-phe-ca-cao')
  })
})

test.describe('unsaved-product-notice: the title opens the store, and unsaved product changes ask first', () => {
  const name = (page: Page) => page.getByLabel('Tên sản phẩm', { exact: true })
  const answer = (page: Page, label: string) => unsavedNotice(page).getByRole('button', { name: label }).click()
  const expectStore = async (page: Page) => {
    await expect(page).toHaveURL('/')
    await expect(page.getByRole('searchbox')).toBeVisible()
  }

  test('R1, R6: from a page with nothing unsaved, a changed category included, the title opens the store in the same tab, and Thy stays signed in', async ({ page }) => {
    await signIn(page, '/admin/categories')
    await storeLink(page).click()
    await expectStore(page)
    await page.goto('/admin')
    await expect(page).toHaveURL('/admin')

    await page.goto('/admin/categories/11')
    await page.getByLabel('Tên danh mục').fill('Trà và cà phê')
    await storeLink(page).click()
    await expectStore(page)
  })

  test('R2: a product as it was opened, or typed back to it, asks nothing', async ({ page }) => {
    await signIn(page, '/admin/products/9')
    await name(page).fill('Đổi tên')
    await name(page).fill('Nước suối tinh khiết')
    await storeLink(page).click()
    await expectStore(page)
  })

  test('R2: a new product’s name, a pack’s price, whether a pack is for sale and a chosen photo each ask', async ({ page }) => {
    const photo = await sharp({ create: { width: 300, height: 200, channels: 3, background: '#2e7d32' } }).jpeg().toBuffer()
    await signIn(page)
    for (const [path, change] of [
      ['/admin/products/new', () => name(page).fill('Trà ô long')],
      ['/admin/products/9/packs/11', () => page.getByLabel('Giá (₫)', { exact: true }).fill('6.000')],
      ['/admin/products/9/packs/11', () => page.getByRole('checkbox', { name: 'Đang bán trong cửa hàng' }).uncheck()],
      ['/admin/products/9', () => choosePhoto(page, photo)],
    ] as const) {
      await page.goto(path)
      await change()
      if (path === '/admin/products/9') await expect(photoSection(page).getByRole('status')).toHaveText('Ảnh mới, chưa lưu.')
      await storeLink(page).click()
      await expect(unsavedNotice(page), path).toContainText('Nếu rời trang này, các thay đổi của sản phẩm sẽ mất.')
      await answer(page, 'Rời đi')
      await expectStore(page)
    }
  })

  test('R3, R4: every link and Đăng xuất ask, Ở lại keeps the typing and gives focus back, and Rời đi goes there', async ({ page }) => {
    await signIn(page, '/admin/products/9')
    const main = page.getByRole('main')
    await name(page).fill('Đổi tên')
    const signOut = page.getByRole('button', { name: 'Đăng xuất' })
    for (const control of [
      storeLink(page),
      page.getByRole('navigation', { name: 'Quản lý' }).getByRole('link', { name: 'Đơn hàng' }),
      main.getByRole('link', { name: 'Sản phẩm', exact: true }),
      main.getByRole('link', { name: 'Lốc 6 chai' }),
      signOut,
    ]) {
      await control.click()
      await answer(page, 'Ở lại')
      await expect(unsavedNotice(page)).toHaveCount(0)
      await expect(control).toBeFocused()
      await expect(page).toHaveURL('/admin/products/9')
      await expect(name(page)).toHaveValue('Đổi tên')
    }

    await main.getByRole('link', { name: 'Lốc 6 chai' }).click()
    await answer(page, 'Rời đi')
    await expect(page).toHaveURL('/admin/products/9/packs/12')
    // The dropped change is gone, and a page with nothing unsaved asks nothing.
    await main.getByRole('link', { name: 'Nước suối tinh khiết' }).click()
    await expect(name(page)).toHaveValue('Nước suối tinh khiết')

    await name(page).fill('Đổi tên')
    await signOut.click()
    await answer(page, 'Rời đi')
    await expect(page).toHaveURL('/admin/sign-in')
  })

  test('R4, R5: a reload has the browser ask only with something unsaved, and Rời đi to the store doesn’t ask twice', async ({ page }) => {
    const asked: string[] = []
    page.on('dialog', async (dialog) => {
      asked.push(dialog.type())
      await dialog.accept()
    })
    await signIn(page, '/admin/products/9')
    await page.reload()
    expect(asked).toEqual([])
    await name(page).fill('Đổi tên')
    await page.reload()
    expect(asked).toEqual(['beforeunload'])

    await name(page).fill('Đổi tên')
    await storeLink(page).click()
    await answer(page, 'Rời đi')
    await expectStore(page)
    expect(asked).toEqual(['beforeunload'])
  })

  test('R6: the title opened in a new tab asks nothing and leaves the form as it was', async ({ page }) => {
    await signIn(page, '/admin/products/9')
    await name(page).fill('Đổi tên')
    const opened = page.context().waitForEvent('page')
    await storeLink(page).click({ modifiers: ['ControlOrMeta'] })
    await expectStore(await opened)
    await expect(unsavedNotice(page)).toHaveCount(0)
    await expect(name(page)).toHaveValue('Đổi tên')
  })

  test('R7: from the keyboard alone, the notice opens on Ở lại, closes with Esc and leaves, and it fits both widths, passes axe and logs nothing', async ({ page }) => {
    const problems: string[] = []
    page.on('console', (m) => ['error', 'warning'].includes(m.type()) && problems.push(m.text()))
    await signIn(page, '/admin/products/9')
    await tabTo(page, name(page))
    await page.keyboard.type(' mới')
    await tabTo(page, storeLink(page))
    await page.keyboard.press('Enter')
    await expect(unsavedNotice(page).getByRole('button', { name: 'Ở lại' })).toBeFocused()
    await expectAccessibleAtBothWidths(page, ADMIN_SIZES)
    await page.keyboard.press('Escape')
    await expect(unsavedNotice(page)).toHaveCount(0)
    await expect(storeLink(page)).toBeFocused()

    await page.keyboard.press('Enter')
    await tabTo(page, unsavedNotice(page).getByRole('button', { name: 'Rời đi' }))
    await page.keyboard.press('Enter')
    await expectStore(page)
    expect(problems).toEqual([])
  })
})
