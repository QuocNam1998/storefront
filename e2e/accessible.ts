import AxeBuilder from '@axe-core/playwright'
import { expect, type Page } from '@playwright/test'

const STORE_SIZES = [
  { width: 390, height: 844 },
  { width: 1366, height: 900 },
]

/** Checks the page as it stands at phone and desktop width: no sideways scrolling and a clean axe scan, then puts the size back. */
export async function expectAccessibleAtBothWidths(page: Page, sizes = STORE_SIZES) {
  const size = page.viewportSize()
  for (const { width, height } of sizes) {
    await page.setViewportSize({ width, height })
    expect(await page.locator('html').evaluate((html) => html.scrollWidth <= html.clientWidth), `fits ${width} px`).toBe(true)
    const { violations } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze()
    expect(violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`)).toEqual([])
  }
  if (size) await page.setViewportSize(size)
}
