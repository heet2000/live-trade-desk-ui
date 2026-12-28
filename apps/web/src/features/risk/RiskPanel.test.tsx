import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'

import { mockApi, renderPage, reply } from '../../test/mockPage'
import { limitOf, type Risk } from '../../shared/riskLimits'
import { RiskPanel } from './RiskPanel'

const risk = (over: Partial<Risk> = {}): Risk => ({
  ...{ dailyLossPercent: 3, maxDrawdownPercent: null, maxOpenTrades: null, trendRiskPercent: null },
  account: {
    ...{ value: 98500, lostToday: 1500, lostTodayPercent: 1.5, drawdown: 2000, drawdownPercent: 1.99 },
    ...{ openTrades: 2, heldBack: null, engineRunning: true },
  },
  ...over,
})
const GET = 'GET /api/v1/risk'
const PUT = 'PUT /api/v1/risk'

const allOff = { maxDrawdownPercent: null, maxOpenTrades: null, trendRiskPercent: null }
/** A backend that keeps what it is sent. */
function open(first: Risk = risk()) {
  let saved = first
  const calls = mockApi({
    [GET]: () => saved,
    [PUT]: (_url: string, init?: RequestInit) => {
      saved = {
        ...saved,
        ...(JSON.parse(typeof init?.body === 'string' ? init.body : '{}') as Partial<Risk>),
      }
      return saved
    },
  })
  renderPage(<RiskPanel />)
  return () => calls.filter((call) => call.method === 'PUT').map((call) => call.body)
}

describe('risk limits', () => {
  it('shows the limits and where the account stands', async () => {
    open()
    expect(await screen.findByLabelText('Daily loss limit')).toHaveValue('3')
    expect(screen.getByRole('switch', { name: 'Daily loss limit: on' })).toBeChecked()
    expect(screen.getByLabelText('Drawdown limit')).toBeDisabled()
    expect(screen.getByRole('switch', { name: 'Drawdown limit: on' })).not.toBeChecked()
    expect(screen.getByText('1 of 4 on')).toBeInTheDocument()
    expect(screen.getByText('Lost today').nextElementSibling).toHaveTextContent('₹1,500 (1.50%)')
    expect(screen.queryByRole('status')).toBeNull()
  })

  it('warns when every limit is off', async () => {
    open(risk({ dailyLossPercent: null }))
    expect(await screen.findByText('All 4 are off')).toBeInTheDocument()
  })

  it('saves a changed number with Enter, once, and sends the other limits as they are', async () => {
    const saves = open()
    const field = await screen.findByLabelText('Daily loss limit')
    await userEvent.clear(field)
    await userEvent.type(field, '2,5{Enter}')
    await userEvent.tab() // leaving the field does not send it again
    await waitFor(() => {
      expect(screen.getByLabelText('Daily loss limit')).toHaveValue('2.5')
    })
    expect(saves()).toEqual([{ dailyLossPercent: 2.5, ...allOff, countDrawdownAfresh: false }])
  })

  it('switches a limit on: its field gets the focus, and leaving it saves the number', async () => {
    const saves = open()
    await userEvent.click(await screen.findByRole('switch', { name: 'Most open trades: on' }))
    expect(screen.getByLabelText('Most open trades')).toHaveFocus()
    expect(saves()).toEqual([]) // nothing to save before there is a number
    await userEvent.keyboard('4')
    await userEvent.tab()
    await waitFor(() => {
      expect(screen.getByText('2 of 4 on')).toBeInTheDocument()
    })
    expect(saves()).toEqual([
      { dailyLossPercent: 3, ...allOff, maxOpenTrades: 4, countDrawdownAfresh: false },
    ])
  })

  it('a limit that is switched on and left empty is off again, and nothing is sent', async () => {
    const saves = open()
    await userEvent.click(await screen.findByRole('switch', { name: 'Most open trades: on' }))
    await userEvent.tab()
    expect(screen.getByRole('switch', { name: 'Most open trades: on' })).not.toBeChecked()
    expect(saves()).toEqual([])
  })

  it('switches a limit off at once', async () => {
    const saves = open()
    await userEvent.click(await screen.findByRole('switch', { name: 'Daily loss limit: on' }))
    expect(await screen.findByText('All 4 are off')).toBeInTheDocument()
    expect(saves()).toEqual([{ dailyLossPercent: null, ...allOff, countDrawdownAfresh: false }])
  })

  it('does not send a wrong number', async () => {
    const saves = open()
    await userEvent.click(await screen.findByRole('switch', { name: 'Most open trades: on' }))
    await userEvent.keyboard('2.5{Enter}')
    expect(screen.getByLabelText('Most open trades')).toHaveAccessibleDescription(
      'Enter a whole number from 1 to 100.',
    )
    expect(saves()).toEqual([])
  })

  it('counts the drawdown from now only when asked', async () => {
    const saves = open(risk({ maxDrawdownPercent: 10 }))
    await userEvent.click(await screen.findByRole('button', { name: 'Count from now' }))
    await waitFor(() => {
      expect(saves()).toEqual([
        { dailyLossPercent: 3, ...allOff, maxDrawdownPercent: 10, countDrawdownAfresh: true },
      ])
    })
  })

  it('says why no trade opens, and when the engine does not run', async () => {
    const { account } = risk()
    if (!account) throw new Error('no account')
    open(
      risk({ account: { ...account, heldBack: 'the daily loss limit was reached', engineRunning: false } }),
    )
    expect(
      await screen.findByText('No new trade opens now: the daily loss limit was reached.'),
    ).toBeInTheDocument()
    expect(screen.getByText(/^The trading engine is not running/)).toBeInTheDocument()
  })

  it('shows a refusal and the saved number again; asks for a newer backend when this one has no limits', async () => {
    mockApi({ [GET]: risk({ account: null }), [PUT]: reply(500, { detail: 'not saved' }) })
    const first = renderPage(<RiskPanel />)
    await userEvent.type(await screen.findByLabelText('Daily loss limit'), '5{Enter}')
    expect(await screen.findByRole('alert')).toHaveTextContent('not saved')
    expect(screen.getByLabelText('Daily loss limit')).toHaveValue('3')
    first.unmount()
    mockApi({})
    renderPage(<RiskPanel />)
    expect(await screen.findByText(/^Risk limits need a newer backend/)).toBeInTheDocument()
  })
})

it('reads a number as people type it', () => {
  expect([limitOf(''), limitOf(' 2,5 '), limitOf('100')]).toEqual([null, 2.5, 100])
  expect(['0', '-1', '101', 'abc'].map((text) => limitOf(text))).toEqual(Array(4).fill(undefined))
  expect([limitOf('2.5', true), limitOf('3', true)]).toEqual([undefined, 3])
})
