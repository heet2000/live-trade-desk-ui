import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi, type Mock } from 'vitest'

import { mockApi, renderPage, reply } from '../../test/utils'
import { StrategyRulesPage } from './StrategyRulesPage'
import { PLAN_B } from '../../test/strategyData'

const STRATEGY_ID = 'gold-petal-plan-b'
const PDF = `/api/v1/strategies/${STRATEGY_ID}/rules.pdf`
const open = () => {
  renderPage(<StrategyRulesPage />, '/strategies/:strategyId', `/strategies/${STRATEGY_ID}`)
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
  it('shows its rules PDF from the backend, with open and save links', async () => {
    const calls = withPdf({ [`GET /api/v1/strategies/${STRATEGY_ID}`]: PLAN_B }, pdfBytes)
    open()
    expect(await screen.findByRole('heading', { level: 1, name: 'Gold Petal Plan B' })).toBeInTheDocument()
    expect(screen.getByText('Paper trading')).toBeInTheDocument()
    expect(screen.getByText(/gold-petal-plan-b · v1 · MCX:GOLDPETAL · 1m/)).toBeInTheDocument()

    const frame = await screen.findByTitle('Rules of Gold Petal Plan B (PDF)')
    expect(frame).toHaveAttribute('src', 'blob:rules')
    expect(screen.getByRole('link', { name: 'Open the PDF' })).toHaveAttribute('href', 'blob:rules')
    expect(screen.getByRole('link', { name: 'Save the PDF' })).toHaveAttribute(
      'download',
      'gold-petal-plan-b-v1-rules.pdf',
    )
    expect(screen.getByRole('link', { name: /All strategies/ })).toHaveAttribute('href', '/strategies')
    expect(calls.map((call) => call.url)).toEqual([`/api/v1/strategies/${STRATEGY_ID}`, PDF])
    // the page has no tabs or actions: rules only
    expect(screen.queryByRole('navigation')).toBeNull()
    expect(screen.queryByRole('button')).toBeNull()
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
    expect(note).toHaveTextContent('The rules PDF is not available yet.')
    expect(note).toHaveTextContent(`This backend version has no rules PDF API (GET ${PDF})`)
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
    expect(
      screen.getByText('The backend has no registered strategy “gold-petal-plan-b”.'),
    ).toBeInTheDocument()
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
