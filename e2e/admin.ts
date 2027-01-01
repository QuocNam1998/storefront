import { createRequire } from 'node:module'
import { expect, type Page } from '@playwright/test'
import { TEST_ADMIN_PASSWORD } from '../db/db.mjs'
import { PHOTO_PORT } from './photo-store.mjs'
import { ORDER } from './seed'

/** Makes the tests' photos. Loaded this way because Playwright crashes on Node 22 when a test file imports it as usual. */
export const sharp: typeof import('sharp').default = createRequire(import.meta.url)('sharp')

/** Thy's phone at the counter and her computer (R34). */
export const ADMIN_SIZES = [
  { width: 412, height: 915 },
  { width: 1280, height: 800 },
]

/** Every admin page, for the checks that go through them all. */
export const ADMIN_PAGES = [
  '/admin',
  '/admin/orders',
  '/admin/orders?status=all&q=xyz',
  `/admin/orders/${ORDER.number}`,
  '/admin/products',
  '/admin/products?category=nuoc-uong&q=xyz',
  '/admin/products/new',
  '/admin/products/10',
  '/admin/products/9/packs/new',
  '/admin/products/9/packs/13',
  '/admin/categories',
  '/admin/categories/new',
  '/admin/categories/new?parent=nuoc-uong',
  '/admin/categories/2',
  '/admin/categories/11',
  '/admin/nonsense',
]

/** Signs in on the sign-in page and waits for the page that was asked for. */
export async function signIn(page: Page, next = '/admin') {
  await page.goto(`/admin/sign-in?next=${encodeURIComponent(next)}`)
  await page.getByLabel('Mật khẩu', { exact: true }).fill(TEST_ADMIN_PASSWORD)
  await page.getByRole('button', { name: 'Đăng nhập' }).click()
  await expect(page).toHaveURL(next)
}

/** The admin header's link to the store. */
export const storeLink = (page: Page) => page.getByRole('banner').getByRole('link', { name: 'Quản lý cửa hàng' })

/** The notice that asks before leaving unsaved changes. */
export const unsavedNotice = (page: Page) => page.getByRole('alertdialog', { name: 'Bạn chưa lưu thay đổi' })

/** Lets every page of this browser load the photos the store has saved, which the stand-in photo store holds. */
export async function servePhotos(page: Page) {
  await page.context().route('**/photos/products/*', async (route) => {
    const { pathname } = new URL(route.request().url())
    await route.fulfill({ response: await route.fetch({ url: `http://localhost:${PHOTO_PORT}${pathname}` }) })
  })
}

/** The product form's photo section. */
export const photoSection = (page: Page) => page.getByRole('group', { name: 'Ảnh sản phẩm (không bắt buộc)' })

/** Chooses a file in the photo section, as the device's file picker would hand it over. */
export async function choosePhoto(page: Page, buffer: Buffer, name = 'anh.jpg', mimeType = 'image/jpeg') {
  await photoSection(page).locator('input[type="file"]').setInputFiles({ name, mimeType, buffer })
}
