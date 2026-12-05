import { expect, type Locator, type Page } from '@playwright/test'

/**
 * Presses Tab until the target has focus, checking that every control passed on the way shows a focus ring.
 * Tabbing past the last control leaves the page for the browser's own controls and then starts again at the top,
 * which the page sees as nothing focused; that stop is skipped.
 */
export async function tabTo(page: Page, target: Locator) {
  for (let i = 0; i < 80; i++) {
    await page.keyboard.press('Tab')
    const ring = await page.evaluate(() => {
      const el = document.activeElement as HTMLElement
      const s = getComputedStyle(el)
      const outline = s.outlineStyle !== 'none' && parseFloat(s.outlineWidth) > 0
      return { left: el === document.body, outline, shadow: s.boxShadow !== 'none', tag: el.outerHTML.slice(0, 60) }
    })
    if (ring.left) continue
    expect(ring.outline || ring.shadow, `no focus ring on ${ring.tag}`).toBe(true)
    if (await target.evaluate((el) => el === document.activeElement)) return
  }
  throw new Error('Never reached the target with Tab')
}
