import { expect, test } from '@playwright/test'

/** The sign-in page's layout, signed out: needs only this frontend (make dev or make up). */
for (const [width, height] of [
  [1440, 900],
  [820, 900],
  [390, 700],
] as const) {
  test(`at ${String(width)} px the sign-in page has room for its text, and the whole form can be reached`, async ({
    page,
  }) => {
    await page.route(/\/api\//, (route) => route.fulfill({ status: 401, json: { detail: 'Not signed in' } }))
    await page.setViewportSize({ width, height })
    await page.goto('/login')

    const about = await page.getByRole('region', { name: 'About the desk' }).boundingBox()
    const form = await page.getByRole('region', { name: 'Sign in' }).boundingBox()
    if (!about || !form) throw new Error('a section of the page is missing')
    if (width > 800) {
      // side by side, about half each
      expect(about.width).toBeGreaterThan(width * 0.4)
      expect(form.y).toBe(about.y)
    } else {
      // one under the other, full width
      expect(about.width).toBe(width)
      expect(form.y).toBeGreaterThanOrEqual(about.y + about.height)
    }

    // nothing runs off the side
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width)

    // a person can scroll to the last button (a wheel does not move a page with overflow: hidden)
    await page.mouse.move(width / 2, height / 2)
    await page.mouse.wheel(0, 5000)
    await expect(page.getByRole('button', { name: 'Open demo workspace' })).toBeInViewport({ ratio: 1 })
  })
}
