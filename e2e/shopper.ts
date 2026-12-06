import type { Page } from '@playwright/test'

/** Fills checkout with a valid Vietnamese address, under this name. */
export async function fillCheckout(page: Page, name = 'Nguyễn Thị Lan') {
  await page.getByLabel('Họ và tên').fill(name)
  await page.getByLabel('Số điện thoại').fill('090 123 4567')
  await page.getByLabel('Số nhà, tên đường').fill('12 Lê Lợi')
  await page.getByLabel('Phường/Xã').fill('Phường Bến Nghé')
  await page.getByRole('combobox', { name: 'Tỉnh/Thành phố' }).click()
  await page.getByRole('option', { name: 'TP. Hồ Chí Minh', exact: true }).click()
}

export const placeOrder = (page: Page) => page.getByRole('button', { name: /^(Đặt hàng|Đang đặt hàng…)$/ }).click()

/** Waits for the server to answer the next cart change or order. */
export const answered = (page: Page) => page.waitForResponse((r) => r.request().method() === 'POST' && Boolean(r.request().headers()['next-action']))

export const productInfo = (page: Page) => page.getByRole('region', { name: 'Thông tin', exact: true })

/** The product page's Thông tin table as screen readers pair it: each row's label with its value. */
export async function productInfoRows(page: Page): Promise<string[][]> {
  const rows = productInfo(page).getByRole('row')
  await rows.first().waitFor()
  return Promise.all((await rows.all()).map(async (row) => [await row.getByRole('rowheader').innerText(), await row.getByRole('cell').innerText()]))
}
