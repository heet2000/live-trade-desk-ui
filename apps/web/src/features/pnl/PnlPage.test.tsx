import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { useDisplaySettings } from '../../lib/displaySettings'
import { pnlRoutes, pnlTrade } from '../../test/pnlData'
import { PLAN_B } from '../../test/strategyData'
import { mockApi, renderPage, reply } from '../../test/mockPage'
import { PnlPage } from './PnlPage'

const URL_B = 'GET /api/v1/strategies/gold-petal-plan-b/pnl'
const data = pnlRoutes([
  pnlTrade(1, '2026-11-27', 90),
  pnlTrade(2, '2026-12-22', 1000),
  pnlTrade(3, '2026-12-22', 200, { strategyName: 'MRB', reason: 'target' }),
  pnlTrade(4, '2026-12-23', 100),
  pnlTrade(5, '2026-12-24', -1100, { side: 'sell', strategyName: 'Trend', reason: 'stop' }),
  pnlTrade(6, '2026-12-28', 0),
])
const open = (routes: Record<string, unknown> = {}, url = '/pnl') => {
  const calls = mockApi({ 'GET /api/v1/strategies': [PLAN_B], ...data, ...routes })
  renderPage(<PnlPage />, '/pnl', url)
  return calls
}
const cell = (name: RegExp) => screen.findByRole('button', { name })
const rows = () =>
  within(screen.getByRole('region', { name: 'Trade history' }))
    .getAllByRole('row')
    .slice(1)

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-28T10:00:00Z') })
  useDisplaySettings.setState({ timeZone: 'Asia/Kolkata' })
})
afterEach(() => {
  vi.useRealTimers()
})

describe('P&L', () => {
  it('shows this month day by day: green or red, darker for a bigger result', async () => {
    open()
    const best = await cell(/^22 Dec 2026/)
    expect(best).toHaveAccessibleName('22 Dec 2026: profit +₹1,200, 2 trades')
    expect(best).toHaveAttribute('data-tone', 'positive')
    expect(best).toHaveAttribute('data-level', '4')
    expect(await cell(/^23 Dec 2026/)).toHaveAttribute('data-level', '1')
    const loss = await cell(/^24 Dec 2026: loss −₹1,100, 1 trade$/)
    expect([loss.dataset.tone, loss.dataset.level]).toEqual(['negative', '4'])
    const even = await cell(/^28 Dec 2026: no profit or loss ₹0/)
    expect([even.dataset.tone, even.dataset.level]).toEqual([undefined, '0'])
    expect(even.closest('td')).toHaveAttribute('data-today', 'true')
    expect(screen.queryByRole('button', { name: /^25 Dec/ })).toBeNull() // no trade: nothing to open
    const calendar = screen.getByRole('region', { name: 'Profit and loss by day' })
    expect(calendar).toHaveTextContent('+₹2005 trades this month')
    expect(screen.getByText('Total P&L').nextElementSibling).toHaveTextContent('+₹290')
    expect(screen.getByText('Won').nextElementSibling).toHaveTextContent('4')
    expect(screen.getByText('Lost').nextElementSibling).toHaveTextContent('1')
  })

  it('lists every trade, newest first, and those of one day when it is picked', async () => {
    const calls = open()
    await cell(/^22 Dec/)
    await waitFor(() => {
      expect(rows()).toHaveLength(6)
    })
    expect([...(rows()[1]?.children ?? [])].map((child) => child.textContent)).toEqual([
      ...[
        '24 Dec, 12:00',
        'Sell 3 g, Gold Petal',
        'Trend',
        '24 Dec, 09:30',
        '12,500.00',
        '12,550.50',
        'Stop',
      ],
      ...['₹15', '−₹1,100'],
    ])
    await userEvent.click(await cell(/^22 Dec/))
    expect(await cell(/^22 Dec/)).toHaveAttribute('aria-pressed', 'true')
    await waitFor(() => {
      expect(rows()).toHaveLength(2)
    })
    expect(calls.at(-1)?.url).toBe('/api/v1/strategies/gold-petal-plan-b/trades?day=2026-12-22')
    expect(screen.getByText('2 trades closed on 22 Dec 2026')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Show all days' }))
    await waitFor(() => {
      expect(rows()).toHaveLength(6)
    })
    await userEvent.click(await cell(/^23 Dec/))
    await userEvent.click(await cell(/^23 Dec/)) // a second click: all again
    await waitFor(() => {
      expect(rows()).toHaveLength(6)
    })
  })

  it('goes back to the first month with a trade and forward to this month', async () => {
    open()
    await userEvent.click(await cell(/^22 Dec/))
    const before = screen.getByRole('button', { name: 'Month before' })
    const after = screen.getByRole('button', { name: 'Month after' })
    expect(after).toBeDisabled()
    await userEvent.click(before)
    expect(screen.getByRole('heading', { name: 'November 2026' })).toBeInTheDocument()
    expect(await cell(/^27 Nov 2026: profit \+₹90/)).toHaveAttribute('data-level', '4') // its month's biggest
    expect(before).toBeDisabled()
    await waitFor(() => {
      expect(rows()).toHaveLength(6) // the picked day went with its month
    })
    await userEvent.click(after)
    expect(screen.getByRole('heading', { name: 'December 2026' })).toBeInTheDocument()
  })

  it('has every registered strategy in the list, and shows the one that is picked', async () => {
    const other = { ...PLAN_B, strategyId: 'other', name: 'Other plan' }
    const calls = open({
      'GET /api/v1/strategies': [PLAN_B, other],
      ...pnlRoutes([], 'other'),
    })
    await cell(/^22 Dec/)
    const list = screen.getByRole('combobox', { name: 'Strategy' })
    expect(
      within(list)
        .getAllByRole('option')
        .map((option) => option.textContent),
    ).toEqual([...['Gold Petal Plan B', 'Other plan']])
    await userEvent.selectOptions(list, 'Other plan')
    expect(await screen.findByText(/^No closed trades yet/)).toBeInTheDocument()
    expect(list).toHaveValue('other')
    expect(calls.map((call) => call.url)).toContain('/api/v1/strategies/other/pnl')
  })

  it('opens with the strategy of the address', async () => {
    const other = { ...PLAN_B, strategyId: 'other', name: 'Other plan' }
    const both = {
      'GET /api/v1/strategies': [PLAN_B, other],
      ...pnlRoutes([], 'other'),
    }
    open(both, '/pnl?strategy=other')
    await waitFor(() => {
      expect(screen.getByRole('combobox', { name: 'Strategy' })).toHaveValue('other')
    })
  })

  it('shows 50 trades at a time', async () => {
    const many = Array.from({ length: 70 }, (_, index) => pnlTrade(index, '2026-12-22', 1))
    const calls = open(pnlRoutes(many))
    const more = await screen.findByRole('button', { name: 'Show more' })
    expect(rows()).toHaveLength(50)
    expect(screen.getByText('70 trades, newest first')).toBeInTheDocument()
    await userEvent.click(more)
    await waitFor(() => {
      expect(rows()).toHaveLength(70)
    })
    expect(calls.at(-1)?.url).toBe('/api/v1/strategies/gold-petal-plan-b/trades?cursor=50')
    expect(screen.queryByRole('button', { name: 'Show more' })).toBeNull()
  })

  it('keeps the calendar when only the list of trades fails', async () => {
    const trades = 'GET /api/v1/strategies/gold-petal-plan-b/trades'
    open({ [trades]: reply(500, { detail: 'too slow' }) })
    expect(await screen.findByRole('alert')).toHaveTextContent('too slow')
    expect(await cell(/^22 Dec/)).toBeInTheDocument()
  })

  it('says when the backend is too old for the list of trades', async () => {
    open({ 'GET /api/v1/strategies/gold-petal-plan-b/trades': reply(404, { detail: 'Not Found' }) })
    expect(await screen.findByText(/^The list of trades needs a newer backend/)).toBeInTheDocument()
  })

  it('says what is missing: an older backend, an error, no strategy', async () => {
    mockApi({ 'GET /api/v1/strategies': [PLAN_B] })
    const first = renderPage(<PnlPage />, '/pnl')
    expect(await screen.findByText(/^P&L needs a newer backend/)).toBeInTheDocument()
    first.unmount()
    mockApi({ 'GET /api/v1/strategies': [PLAN_B], [URL_B]: reply(500, { detail: 'database is down' }) })
    const second = renderPage(<PnlPage />, '/pnl')
    expect(await screen.findByRole('alert')).toHaveTextContent('database is down')
    second.unmount()
    mockApi({ 'GET /api/v1/strategies': [] })
    renderPage(<PnlPage />, '/pnl')
    expect(await screen.findByText('There are no strategies yet.')).toBeInTheDocument()
  })
})
