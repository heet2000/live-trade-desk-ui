import { act, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it } from 'vitest'

import { useDesk, type LiveInstrument } from '@desk/live-stream'
import { instrument, snapshot, trade } from '../../test/liveData'
import { mockApi, renderPage, reply } from '../../test/mockPage'
import { pnlRoutes, pnlTrade } from '../../test/pnlData'
import { PLAN_B, PLAN_B_RULES } from '../../test/strategyData'
import { StrategiesPage } from './StrategiesPage'

const RULES = 'GET /api/v1/strategies/gold-petal-plan-b/rules'
const card = async (name = 'Gold Petal Plan B') => within(await screen.findByRole('region', { name }))
const fact = async (name: string) => (await card()).getByText(name, { selector: 'dt' }).nextElementSibling
const seed = (instruments: LiveInstrument[]) => {
  act(() => {
    useDesk.getState().reset()
    useDesk.getState().seedLive(snapshot(instruments))
  })
}
function open(routes: Record<string, unknown> = {}) {
  const calls = mockApi({ 'GET /api/v1/strategies': [PLAN_B], [RULES]: PLAN_B_RULES, ...routes })
  renderPage(<StrategiesPage />, '/strategies')
  return calls
}

beforeEach(() => {
  useDesk.getState().reset()
})

describe('Strategies', () => {
  it('has a card for the strategy with its rules and its result', async () => {
    open(pnlRoutes([pnlTrade(1, '2026-12-22', 1000), pnlTrade(2, '2026-12-23', -300)]))
    expect((await card()).getByRole('heading', { level: 2, name: 'Gold Petal Plan B' })).toBeInTheDocument()
    expect((await card()).getByText('Paper trading')).toBeInTheDocument()
    expect(await screen.findByText('1 strategy with 2 rules')).toBeInTheDocument()
    expect((await card()).getByText('HAB and Trend Trade')).toBeInTheDocument()
    expect(await fact('Rules inside')).toHaveTextContent('2')
    await waitFor(async () => {
      expect(await fact('Total P&L')).toHaveTextContent('+₹700')
    })
    expect(await fact('Closed trades')).toHaveTextContent('2')
  })

  it('has a card for every strategy that the backend knows, whatever its name', async () => {
    open({ 'GET /api/v1/strategies': [PLAN_B, { ...PLAN_B, strategyId: 'other', name: 'Other plan' }] })
    await screen.findByText('2 strategies with 2 rules')
    expect(await card('Other plan')).toBeDefined()
    // without rules as data its card opens the page with the PDF
    expect((await card('Other plan')).getByRole('link', { name: 'Read its rules' })).toHaveAttribute(
      'href',
      '/strategies/other',
    )
  })

  it('counts open trades from Live, and shows a dash while that is missing', async () => {
    open()
    expect(await fact('Open trades')).toHaveTextContent('–')
    expect(await fact('Trades')).toHaveTextContent('MCX:GOLDPETAL')
    seed([instrument({ trades: [] })])
    expect(await fact('Open trades')).toHaveTextContent('0')
    expect(await fact('Trades')).toHaveTextContent('Gold Petal, MCX')
    const other = trade({ tradeKey: 'gp-3', strategyId: 'other' })
    seed([instrument({ trades: [trade(), trade({ tradeKey: 'gp-2' }), other] })])
    expect(await fact('Open trades')).toHaveTextContent('2')
  })

  it('opens to a card for each rule, with the price of its next entry', async () => {
    open()
    const plan = {
      ...{ strategyId: 'gold-petal-plan-b', strategyName: 'HAB', candle: '5m', note: '', heldBack: false },
      ...{ side: 'buy' as const, trigger: 'candle_close' as const, price: 9850 },
    }
    seed([instrument({ plannedEntries: [plan] })])
    const button = await screen.findByRole('button', { name: 'Read all rules' })
    expect(button).toHaveAttribute('aria-expanded', 'false')
    await userEvent.click(button)
    const [first, second] = within(
      screen.getByRole('list', { name: 'Rules of Gold Petal Plan B' }),
    ).getAllByRole('listitem')
    if (!first || !second) throw new Error('a rule is missing')
    expect(first).toHaveTextContent('It follows a new high.')
    const value = (rule: HTMLElement, label: string) => within(rule).getByText(label).nextElementSibling
    expect(value(first, 'Buy above')).toHaveTextContent('9,850')
    expect(value(first, 'Sell below')).toHaveTextContent('–')
    expect(value(second, 'Buy only, at the')).toHaveTextContent('daily close') // it waits for a time
    expect(within(second).getByRole('link', { name: 'Read Trend Trade' })).toHaveAttribute(
      'href',
      '/strategies/gold-petal-plan-b?rule=Trend%20Trade',
    )
    expect(screen.queryByText('On hold')).toBeNull()
    await userEvent.click(screen.getByRole('button', { name: 'Hide rules' }))
    expect(screen.queryByRole('list', { name: /^Rules of/ })).toBeNull()
  })

  it('says why the rules open nothing now', async () => {
    open()
    seed([instrument({ heldBack: 'the contract ends in 3 trading days' })])
    expect(
      await screen.findByText('Both rules are on hold because the contract ends in 3 trading days.'),
    ).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Read all rules' }))
    expect(screen.getAllByText('On hold')).toHaveLength(2)
  })

  it('says when it is stopped, and starts it again', async () => {
    const calls = open({
      'GET /api/v1/strategies': [{ ...PLAN_B, state: 'PAUSED' }],
      'POST /api/v1/live/resume': { strategies: ['gold-petal-plan-b'] },
    })
    expect((await card()).getByText('Paused')).toBeInTheDocument()
    expect((await card()).getByText('It is stopped.')).toBeInTheDocument()
    await userEvent.click((await card()).getByRole('button', { name: 'Start again' }))
    await waitFor(() => {
      expect(calls.map((call) => `${call.method} ${call.url}`)).toContain('POST /api/v1/live/resume')
    })
  })

  it('says so when there is no strategy, and shows an error of the backend', async () => {
    mockApi({ 'GET /api/v1/strategies': [] })
    const first = renderPage(<StrategiesPage />, '/strategies')
    expect(await screen.findByText('There are no strategies yet.')).toBeInTheDocument()
    first.unmount()
    mockApi({ 'GET /api/v1/strategies': reply(500, { detail: 'database is down' }) })
    renderPage(<StrategiesPage />, '/strategies')
    expect(await screen.findByRole('alert')).toHaveTextContent('database is down')
    expect(screen.queryByText('There are no strategies yet.')).toBeNull()
  })
})
