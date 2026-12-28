import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi, type Mock } from 'vitest'

import { mockApi, renderPage, reply } from '../../test/mockPage'
import { onScreen } from '../../test/screenSize'
import { PLAN_B, PLAN_B_RULES } from '../../test/strategyData'
import { StrategyRulesPage } from './StrategyRulesPage'

const STRATEGY_ID = 'gold-petal-plan-b'
const PDF = `/api/v1/strategies/${STRATEGY_ID}/rules.pdf`
const open = (search = '') => {
  renderPage(<StrategyRulesPage />, '/strategies/:strategyId', `/strategies/${STRATEGY_ID}${search}`)
}

/** mockApi answers JSON; the PDF comes as bytes, like the backend sends it. */
function withPdf(routes: Record<string, unknown>, pdf: () => Response) {
  const calls = mockApi(routes)
  const json = globalThis.fetch
  vi.stubGlobal(
    'fetch',
    vi.fn((input: RequestInfo | URL, init?: RequestInit) => {
      const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url
      if (url === PDF) {
        calls.push({ method: 'GET', url: PDF, body: undefined, headers: new Headers(init?.headers) })
        return Promise.resolve(pdf())
      }
      return json(input, init)
    }),
  )
  return calls
}
const pdfBytes = () =>
  new Response(new Uint8Array([0x25, 0x50, 0x44, 0x46]), { headers: { 'Content-Type': 'application/pdf' } })

let revoked: Mock<(url: string) => void>
beforeEach(() => {
  vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:rules')
  revoked = vi.fn<(url: string) => void>()
  vi.spyOn(URL, 'revokeObjectURL').mockImplementation(revoked)
})
afterEach(() => {
  vi.restoreAllMocks()
})

describe('a strategy', () => {
  it('without rules as data shows its rules PDF, with open and save links', async () => {
    const calls = withPdf({ [`GET /api/v1/strategies/${STRATEGY_ID}`]: PLAN_B }, pdfBytes)
    open()
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Gold Petal Plan B rules' }),
    ).toBeInTheDocument()

    const frame = await screen.findByTitle('Rules of Gold Petal Plan B (PDF)')
    expect(frame).toHaveAttribute('src', 'blob:rules')
    expect(screen.getByRole('link', { name: 'Open the PDF' })).toHaveAttribute('href', 'blob:rules')
    expect(screen.getByRole('link', { name: 'Save the PDF' })).toHaveAttribute(
      'download',
      'gold-petal-plan-b-v1-rules.pdf',
    )
    expect(calls.map((call) => call.url)).toEqual([
      `/api/v1/strategies/${STRATEGY_ID}`,
      `/api/v1/strategies/${STRATEGY_ID}/rules`,
      PDF,
    ])
  })

  const withRules = () =>
    withPdf(
      {
        [`GET /api/v1/strategies/${STRATEGY_ID}`]: PLAN_B,
        [`GET /api/v1/strategies/${STRATEGY_ID}/rules`]: PLAN_B_RULES,
      },
      pdfBytes,
    )

  it('puts its rules beside each other, and marks the one that it was opened for', async () => {
    withRules()
    open('?rule=Trend%20Trade')
    expect(await screen.findByRole('heading', { level: 1, name: 'Plan B rules' })).toBeInTheDocument()
    expect(screen.getByText('1 strategy, 2 rules: HAB and Trend Trade')).toBeInTheDocument()
    const table = within(screen.getByRole('table', { name: 'Plan B in one minute' }))
    expect(table.getByRole('columnheader', { name: 'HAB' })).not.toHaveAttribute('data-chosen')
    expect(table.getByRole('columnheader', { name: 'Trend Trade' })).toHaveAttribute('data-chosen', 'true')
    expect(table.getByRole('row', { name: /^Stop/ })).toHaveTextContent('StopTrailsFixed')
  })

  it('has the chapters of the book, which open the PDF at their page', async () => {
    withRules()
    open()
    const chapters = await screen.findByRole('region', { name: 'In this book' })
    await waitFor(() => {
      expect(within(chapters).getByRole('link', { name: /HAB/ })).toHaveAttribute('href', 'blob:rules#page=4')
    })
    expect(screen.queryByTitle(/^Rules of/)).toBeNull() // the PDF opens beside the page, not in it
  })

  it('shows one rule at a time on a phone', async () => {
    onScreen('phone')
    withRules()
    open()
    const panel = await screen.findByRole('region', { name: 'Plan B in one minute' })
    expect(panel).toHaveTextContent('A close over the high')
    expect(screen.queryByRole('table')).toBeNull()
    await userEvent.click(screen.getByRole('button', { name: 'Trend Trade' }))
    expect(screen.getByRole('region', { name: 'Plan B in one minute' })).toHaveTextContent('The daily close')
  })

  it('frees the PDF when the page closes', async () => {
    withPdf({ [`GET /api/v1/strategies/${STRATEGY_ID}`]: PLAN_B }, pdfBytes)
    const { unmount } = renderPage(
      <StrategyRulesPage />,
      '/strategies/:strategyId',
      `/strategies/${STRATEGY_ID}`,
    )
    await screen.findByTitle('Rules of Gold Petal Plan B (PDF)')
    unmount()
    await waitFor(() => {
      expect(revoked).toHaveBeenCalledWith('blob:rules')
    })
  })

  it('says the PDF is not available yet when this backend has no rules PDF API', async () => {
    withPdf(
      { [`GET /api/v1/strategies/${STRATEGY_ID}`]: PLAN_B },
      () => new Response(JSON.stringify({ detail: 'Not Found' }), { status: 404 }),
    )
    open()
    const note = await screen.findByRole('status')
    expect(note).toHaveTextContent('The rules PDF needs a newer backend.')
    expect(note).toHaveTextContent('Update the backend and restart it.')
    expect(screen.queryByTitle(/Rules of/)).toBeNull()
  })

  it("shows the backend's own message when it cannot make the PDF, and can try again", async () => {
    let answer = 0
    withPdf({ [`GET /api/v1/strategies/${STRATEGY_ID}`]: PLAN_B }, () =>
      ++answer === 1
        ? new Response(
            JSON.stringify({
              detail: { code: 'RULES_MISSING', message: 'The file of the rules is missing.' },
            }),
            { status: 409 },
          )
        : pdfBytes(),
    )
    const user = userEvent.setup()
    open()
    const note = await screen.findByRole('status')
    expect(note).toHaveTextContent('Could not load the rules PDF. The file of the rules is missing.')
    await user.click(within(note).getByRole('button', { name: 'Try again' }))
    expect(await screen.findByTitle('Rules of Gold Petal Plan B (PDF)')).toBeInTheDocument()
  })

  it('says when the backend has no such strategy, and asks for no PDF', async () => {
    const calls = withPdf(
      {
        [`GET /api/v1/strategies/${STRATEGY_ID}`]: reply(404, {
          detail: "strategy 'gold-petal-plan-b' not found",
        }),
      },
      pdfBytes,
    )
    open()
    expect(await screen.findByRole('heading', { level: 1, name: 'No such strategy' })).toBeInTheDocument()
    expect(screen.getByText('There is no strategy with the id “gold-petal-plan-b”.')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'All strategies' })).toHaveAttribute('href', '/strategies')
    expect(calls.map((call) => call.url)).not.toContain(PDF)
  })

  it('shows other errors of the strategy itself', async () => {
    withPdf(
      { [`GET /api/v1/strategies/${STRATEGY_ID}`]: reply(500, { detail: 'database is down' }) },
      pdfBytes,
    )
    open()
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Could not load the strategy' }),
    ).toBeInTheDocument()
    expect(screen.getByRole('alert')).toHaveTextContent('database is down')
  })
})
