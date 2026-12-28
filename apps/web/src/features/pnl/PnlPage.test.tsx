import { cleanup, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import type { Schemas } from '@desk/api-client'
import { useDisplaySettings } from '../../lib/displaySettings'
import { pnlRoutes, pnlTrade } from '../../test/pnlData'
import { mockApi, renderPage, reply } from '../../test/mockPage'
import { onScreen } from '../../test/screenSize'
import { PLAN_B } from '../../test/strategyData'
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
/** How strong the colour of a day is, in percent. */
const strengthOf = (day: HTMLElement) => Number.parseFloat(day.style.getPropertyValue('--strength'))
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
  it('shows this month day by day: green or red, stronger for a bigger result', async () => {
    open()
    const best = await cell(/^22 Dec 2026/)
    expect(best).toHaveAccessibleName('22 Dec 2026: profit +₹1,200, 2 trades')
    expect(best).toHaveAttribute('data-tone', 'positive')
    expect(strengthOf(best)).toBe(44)
    expect(strengthOf(await cell(/^23 Dec 2026/))).toBeLessThan(20)
    const loss = await cell(/^24 Dec 2026: loss −₹1,100, 1 trade$/)
    expect(loss).toHaveAttribute('data-tone', 'negative')
    expect(strengthOf(loss)).toBeGreaterThan(40)
    const even = await cell(/^28 Dec 2026: no profit or loss ₹0/)
    expect(even).not.toHaveAttribute('data-tone')
    expect(strengthOf(even)).toBe(0)
    expect(even.closest('td')).toHaveAttribute('data-today', 'true')
    expect(screen.queryByRole('button', { name: /^25 Dec/ })).toBeNull() // no trade: nothing to open
    const calendar = screen.getByRole('region', { name: 'Profit and loss by day' })
    expect(calendar).toHaveTextContent('+₹200, 5 trades')
    expect(screen.getByText('Total P&L').nextElementSibling).toHaveTextContent('+₹290')
    expect(screen.getByText('Winning days').nextElementSibling).toHaveTextContent('3 of 5')
    expect(screen.getByText('Biggest fall').nextElementSibling).toHaveTextContent('−₹1,100')
    expect(screen.getByText('Best day').nextElementSibling).toHaveTextContent('+₹1,200')
  })

  it('has Saturday and Sunday only in a month that traded then', async () => {
    open()
    await cell(/^22 Dec 2026/)
    const columns = () => screen.getAllByRole('columnheader').map((header) => header.textContent)
    expect(columns()).not.toContain('Sat')
    cleanup()
    open(pnlRoutes([pnlTrade(1, '2026-12-26', 90)]))
    await cell(/^26 Dec 2026/)
    expect(columns()).toEqual(expect.arrayContaining(['Fri', 'Sat', 'Sun']))
  })

  it('draws how the days add up, for the time that is picked', async () => {
    open()
    expect(await screen.findByRole('img', { name: '+₹200 from 22 Dec to 28 Dec' })).toBeInTheDocument()
    const periods = within(screen.getByRole('group', { name: 'Period' }))
    await userEvent.click(periods.getByRole('button', { name: 'All' }))
    expect(screen.getByRole('img', { name: '+₹290 from 27 Nov to 28 Dec' })).toBeInTheDocument()
  })

  it('shows what each rule made in the month, the best first', async () => {
    open()
    await cell(/^22 Dec/)
    const rules = () =>
      within(screen.getByRole('region', { name: 'P&L by rule' }))
        .getAllByRole('listitem')
        .map((item) => item.textContent)
    expect(rules()).toEqual(['HAB+₹1,100', 'MRB+₹200', 'Trend−₹1,100'])
    await userEvent.click(screen.getByRole('button', { name: 'Month before' }))
    expect(rules()).toEqual(['HAB+₹90'])
  })

  it('leaves the rules out when the backend is too old to send them', async () => {
    const { rules, ...older } = data[URL_B] as Schemas['StrategyPnl']
    expect(rules).toBeDefined()
    open({ [URL_B]: older })
    await cell(/^22 Dec/)
    expect(screen.queryByRole('region', { name: 'P&L by rule' })).toBeNull()
  })

  it('on a phone each trade is a line of a list, and the periods have short names', async () => {
    onScreen('phone')
    open()
    await cell(/^22 Dec/)
    const history = within(screen.getByRole('region', { name: 'Trade history' }))
    expect(await history.findAllByRole('listitem')).toHaveLength(6)
    expect(history.queryByRole('table')).toBeNull()
    expect(history.getAllByRole('listitem')[1]).toHaveTextContent(
      'Sell Trend 24 Dec12,500 → 12,550.50−₹1,100',
    )
    expect(screen.getByRole('group', { name: 'Period' })).toHaveTextContent('1M3MAll')
  })

  it('lists every trade, newest first, and those of one day when it is picked', async () => {
    const calls = open()
    await cell(/^22 Dec/)
    await waitFor(() => {
      expect(rows()).toHaveLength(6)
    })
    expect([...(rows()[1]?.children ?? [])].map((child) => child.textContent)).toEqual([
      ...['24 Dec', 'Sell Trend', '12,500', '12,550.50', '−₹1,100'],
    ])
    expect(rows()[1]).toHaveAttribute(
      'title',
      '3 g, Gold Petal. Opened 24 Dec, 09:30, closed 24 Dec, 12:00. Stop. Costs ₹15.',
    )
    await userEvent.click(await cell(/^22 Dec/))
    expect(await cell(/^22 Dec/)).toHaveAttribute('aria-pressed', 'true')
    await waitFor(() => {
      expect(rows()).toHaveLength(2)
    })
    expect(calls.at(-1)?.url).toBe('/api/v1/strategies/gold-petal-plan-b/trades?day=2026-12-22')
    expect(screen.getByText('2 trades closed on 22 Dec')).toBeInTheDocument()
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
    expect(strengthOf(await cell(/^27 Nov 2026: profit \+₹90/))).toBe(44) // its month's biggest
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

  it('has no list for one strategy: there is nothing to choose', async () => {
    open()
    await cell(/^22 Dec/)
    expect(screen.queryByRole('combobox')).toBeNull()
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
    expect(screen.getByText('Newest first')).toBeInTheDocument()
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
