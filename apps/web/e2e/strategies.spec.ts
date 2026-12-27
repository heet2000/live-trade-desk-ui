import { expect, test } from '@playwright/test'

/** Read-only, against the real backend (make seed in its repo). Strategies are registered there; the UI only shows
 * them: one banner each, and a click shows that strategy's rules PDF. */
test('Strategies shows a banner for every registered strategy; a click opens its rules', async ({ page }) => {
  await page.goto('/login')
  await page.getByRole('button', { name: 'Open demo workspace' }).click()
  await page.getByRole('navigation', { name: 'Pages' }).getByRole('link', { name: 'Strategies' }).click()
  await expect(page.getByRole('heading', { level: 1, name: 'Strategies' })).toBeVisible()
  await expect(page.getByRole('link', { name: /New strategy|Import/ })).toHaveCount(0)

  const api = await page.request.get('/api/v1/strategies')
  expect(api.ok()).toBe(true)
  const rows = (await api.json()) as { strategyId: string; name: string; engine: string }[]
  expect(rows.length).toBeGreaterThan(0)

  const list = page.getByRole('list', { name: 'Registered strategies' })
  await expect(list.getByRole('listitem')).toHaveCount(rows.length)
  for (const r of rows) {
    const card = list.getByRole('link', {
      name: new RegExp(`^${r.name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}, `),
    })
    await expect(card).toBeVisible()
    await expect(card).toContainText(r.strategyId)
    // "Open trades" is a count once the live snapshot is in
    await expect(card.locator('dt:text-is("Open trades") + dd')).toHaveText(/^\d+$/)
  }

  const [first] = rows as [(typeof rows)[number], ...typeof rows]
  await list
    .getByRole('link', { name: new RegExp(`^${first.name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}, `) })
    .click()
  await expect(page).toHaveURL(new RegExp(`/strategies/${first.strategyId}$`))
  await expect(page.getByRole('heading', { level: 1, name: first.name })).toBeVisible()
  // the PDF when the backend serves it, otherwise a plain notice that this backend has no rules PDF API yet
  await expect(
    page
      .getByTitle(`Rules of ${first.name} (PDF)`)
      .or(page.getByText('The rules PDF is not available yet.', { exact: false })),
  ).toBeVisible()
  await page.getByRole('link', { name: 'All strategies' }).click()
  await expect(page.getByRole('heading', { level: 1, name: 'Strategies' })).toBeVisible()
})
