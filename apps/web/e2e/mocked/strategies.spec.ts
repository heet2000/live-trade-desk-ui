import { expect, test, type Page } from '@playwright/test'

/** The Strategies pages with the API answered here: needs only this frontend (make dev or make up). */

// a row in the shape of the real GET /api/v1/strategies/{id}, with long values on purpose
const detail = {
  strategyId: 'gold-petal-plan-b-with-a-long-identifier',
  name: 'Gold Petal Plan B with a long name for a narrow screen',
  state: 'PAPER_TRADING',
  version: 12,
  instruments: ['MCX:GOLDPETAL', 'MCX:GOLDGUINEA', 'MCX:GOLDM'],
  timeframe: '1m',
  updatedAt: '2026-12-26T09:15:00Z',
}

// the smallest valid PDF with one page
const PDF = Buffer.from(
  '%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\n2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj\n' +
    '3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 200 200]>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF\n',
)

async function signedIn(page: Page, pdf: boolean) {
  await page.route(/\/api\//, (route) => {
    const path = new URL(route.request().url()).pathname
    if (path === '/api/auth/me')
      return route.fulfill({ json: { id: 1, email: 'demo@example.test', display_name: 'Demo' } })
    if (path === '/api/v1/strategies') return route.fulfill({ json: [detail] })
    if (path === `/api/v1/strategies/${detail.strategyId}`) return route.fulfill({ json: detail })
    if (path === `/api/v1/strategies/${detail.strategyId}/rules.pdf` && pdf)
      return route.fulfill({ body: PDF, contentType: 'application/pdf' })
    return route.fulfill({ status: 404, json: { detail: 'Not Found' } })
  })
}

/** Elements of the strategy header whose text is wider than their own box. */
const cutOff = (page: Page) =>
  page
    .locator('header')
    .evaluate((heading) =>
      [heading, ...heading.querySelectorAll('*')]
        .filter((element) => element.scrollWidth > element.clientWidth + 1)
        .map(
          (element) =>
            `${element.tagName}.${element.getAttribute('class') ?? ''}: ${String(element.scrollWidth)} > ${String(element.clientWidth)}`,
        ),
    )

/** How far (px) the icon's middle is from the middle of the text next to it: 0 when they share a line. */
const iconOffset = (page: Page, name: string | RegExp) =>
  page
    .getByRole('link', { name })
    .first()
    .evaluate((link) => {
      const icon = Array.from(link.querySelectorAll('svg')).at(-1)
      if (!icon) throw new Error('no icon in the link')
      // the text node that holds the words next to the icon (in the link or a child of it)
      const walk = document.createTreeWalker(icon.parentElement ?? link, NodeFilter.SHOW_TEXT)
      let text: Node | null = walk.nextNode()
      while (text && !text.textContent?.trim()) text = walk.nextNode()
      if (!text) throw new Error('no text next to the icon')
      const range = document.createRange()
      range.selectNodeContents(text)
      const tableRect = range.getBoundingClientRect()
      const itemRect = icon.getBoundingClientRect()
      return Math.abs(tableRect.top + tableRect.height / 2 - (itemRect.top + itemRect.height / 2))
    })

for (const width of [1440, 390]) {
  test(`at ${String(width)} px the link icons sit on the line of their text`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 })
    await signedIn(page, false)
    await page.goto('/strategies')
    expect(await iconOffset(page, new RegExp(`^${detail.name}, `))).toBeLessThan(3)
    await page.goto(`/strategies/${detail.strategyId}`)
    expect(await iconOffset(page, 'All strategies')).toBeLessThan(3)
  })
}

for (const width of [1440, 390]) {
  test(`at ${String(width)} px the strategy header wraps, with nothing cut off`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 })
    await signedIn(page, false)
    await page.goto(`/strategies/${detail.strategyId}`)
    await expect(page.getByRole('heading', { level: 1, name: detail.name })).toBeVisible()
    await expect(page.getByText(/GOLDM · 1m$/)).toBeVisible()
    expect(await cutOff(page)).toEqual([])
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
    await expect(page.getByText('The rules PDF needs a newer backend.')).toBeVisible()
  })
}

test('a banner click shows the rules PDF in the page, with links to open and save it', async ({ page }) => {
  await signedIn(page, true)
  await page.goto('/strategies')
  await page.getByRole('link', { name: new RegExp(`^${detail.name}, `) }).click()
  const frame = page.getByTitle(`Rules of ${detail.name} (PDF)`)
  await expect(frame).toBeVisible()
  expect(await frame.getAttribute('src')).toMatch(/^blob:/)
  await expect(page.getByRole('link', { name: 'Save the PDF' })).toHaveAttribute(
    'download',
    `${detail.strategyId}-v12-rules.pdf`,
  )
  await expect(page.getByRole('link', { name: 'Open the PDF' })).toHaveAttribute('href', /^blob:/)
})
