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

async function signedIn(page: Page, { rules, pdf }: { rules?: unknown; pdf: boolean }) {
  await page.route(/\/api\//, (route) => {
    const path = new URL(route.request().url()).pathname
    if (path === '/api/auth/me')
      return route.fulfill({ json: { id: 1, email: 'demo@example.test', display_name: 'Demo' } })
    if (path === '/api/v1/strategies') return route.fulfill({ json: [detail] })
    if (path === `/api/v1/strategies/${detail.strategyId}`) return route.fulfill({ json: detail })
    if (path === `/api/v1/strategies/${detail.strategyId}/rules` && rules)
      return route.fulfill({ json: rules })
    if (path === `/api/v1/strategies/${detail.strategyId}/rules.pdf` && pdf)
      return route.fulfill({ body: PDF, contentType: 'application/pdf' })
    return route.fulfill({ status: 404, json: { detail: 'Not Found' } })
  })
}

/** Its rules as data: the page then shows them itself, and the PDF opens in a tab of its own. */
const rules = {
  ...{ strategyId: detail.strategyId, shortName: 'Plan B', version: 12 },
  rules: ['HAB', 'MRB', 'Trend Trade'].map((name, index) => ({
    ...{ name, longName: `The long name of ${name}`, strategyName: name, chapter: index + 2 },
    ...{ idea: 'One short sentence about it.', sides: ['buy', 'sell'], opensAt: null },
    summary: [{ label: 'Stop', text: 'Trails' }],
    facts: ['Entry', 'Stop', 'Target'].map((label) => ({ label, text: `The ${label} of ${name}` })),
  })),
  chapters: [{ number: 1, title: 'The plan', page: 1 }],
}

/** Elements in the top of the page whose text is wider than their own box. */
const cutOff = (page: Page) =>
  page.locator('header').evaluate((heading) =>
    [heading, ...heading.querySelectorAll('*')]
      .filter((element) => element.scrollWidth > element.clientWidth + 1)
      .filter((element) => getComputedStyle(element).display !== 'inline')
      .map((element) => `${element.tagName}.${element.getAttribute('class') ?? ''}`),
  )
const scrollsSideways = (page: Page) =>
  page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth)

for (const width of [1440, 834, 390]) {
  test(`at ${String(width)} px the long names wrap, with nothing cut off`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 })
    await signedIn(page, { rules, pdf: false })
    await page.goto('/strategies')
    await page.getByRole('button', { name: 'Read all rules' }).click()
    await expect(page.getByRole('list', { name: /^Rules of/ }).locator('> li')).toHaveCount(3)
    expect(await scrollsSideways(page)).toBe(false)
    await page.getByRole('link', { name: 'Read MRB' }).click()
    await expect(page.getByRole('heading', { level: 1, name: 'Plan B rules' })).toBeVisible()
    await expect(page.getByText('The Entry of MRB')).toBeVisible()
    expect(await cutOff(page)).toEqual([])
    expect(await scrollsSideways(page)).toBe(false)
    await expect(page.getByText('The rules PDF needs a newer backend.')).toBeVisible()
  })
}

test('without rules as data the page shows the PDF, with links to open and save it', async ({ page }) => {
  await signedIn(page, { pdf: true })
  await page.goto('/strategies')
  await page.getByRole('link', { name: 'Read its rules' }).click()
  await expect(page.getByRole('heading', { level: 1, name: `${detail.name} rules` })).toBeVisible()
  const frame = page.getByTitle(`Rules of ${detail.name} (PDF)`)
  await expect(frame).toBeVisible()
  expect(await frame.getAttribute('src')).toMatch(/^blob:/)
  await expect(page.getByRole('link', { name: 'Save the PDF' })).toHaveAttribute(
    'download',
    `${detail.strategyId}-v12-rules.pdf`,
  )
  await expect(page.getByRole('link', { name: 'Open the PDF' })).toHaveAttribute('href', /^blob:/)
})
