import { act, fireEvent, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { useDesk } from '@desk/live-stream'
import type { LiveSnapshot } from '@desk/live-stream'
import { instrument, snapshot, trade } from '../../test/liveData'
import { mockApi, renderPage, reply } from '../../test/utils'
import { LivePage } from './LivePage'
import { ToastView } from './toast'
import { EMPTY_TABS, useTabs } from './tabs'
import { useToast } from './toastStore'

/** Every action on the Live page against a mocked API: nothing here touches a real paper account. */

beforeEach(() => {
  localStorage.clear()
  useDesk.getState().reset()
  useTabs.setState({ ...EMPTY_TABS })
  useToast.getState().dismiss()
})

const page = () =>
  renderPage(
    <>
      <LivePage />
      <ToastView />
    </>,
  )

const toastText = async (text: string | RegExp) => {
  await waitFor(() => {
    expect(document.querySelector('.live-toast')?.textContent).toMatch(text)
  })
}
const posts = (calls: ReturnType<typeof mockApi>, method = 'POST') =>
  calls.filter((call) => call.method === method)

/** The next snapshot from the live channel, as the stream would deliver it. */
const push = (snapshot: LiveSnapshot) => {
  act(() => {
    useDesk.setState({ live: snapshot, liveAt: Date.now() })
  })
}

const two = () =>
  instrument({
    trades: [
      trade(),
      trade({
        tradeKey: 'gp-2',
        strategyName: 'ORB',
        side: 'sell',
        qty: 2,
        entry: 9850,
        stop: 9900,
        target: 9700,
      }),
    ],
  })

async function openGold(user: ReturnType<typeof userEvent.setup>) {
  await user.click(await screen.findByRole('tab', { name: /Gold Petal/ }))
}

describe('Live page: stop and target', () => {
  it('saves new levels with an idempotency key, then Undo puts the old ones back', async () => {
    const calls = mockApi({
      'GET /api/v1/live': snapshot(),
      'PATCH /api/v1/live/trades/gp-1/levels': trade(),
      'GET /api/v1/live/trades/gp-1/prices': { tradeKey: 'gp-1', points: [] },
    })
    const user = userEvent.setup()
    page()
    await openGold(user)
    await user.click(screen.getByRole('button', { name: 'Buy 3 g, HAB, +₹60' }))
    const panel = screen.getByRole('complementary', { name: 'Trade details' })

    const stop = within(panel).getByLabelText('Stop')
    await user.clear(stop)
    await user.type(stop, '9790')
    expect(within(panel).getByText('Loses ₹30 if hit, was ₹150')).toBeInTheDocument()
    await user.click(within(panel).getByRole('button', { name: 'Save' }))

    await toastText('Saved. The new levels are live.')
    const first = posts(calls, 'PATCH')[0]
    expect(first?.body).toEqual({ stop: 9790, target: 9900 })
    expect(first?.headers.get('Idempotency-Key')).toMatch(/^[0-9a-f-]{36}$/)

    const undo = screen.getByRole('button', { name: 'Undo' })
    await user.click(undo)
    await waitFor(() => {
      expect(posts(calls, 'PATCH')).toHaveLength(2)
    })
    expect(posts(calls, 'PATCH')[1]?.body).toEqual({ stop: 9750, target: 9900 })
    expect(posts(calls, 'PATCH')[1]?.headers.get('Idempotency-Key')).not.toBe(
      first?.headers.get('Idempotency-Key'),
    )
  })

  it('a stop on the wrong side of the price cannot be saved', async () => {
    const calls = mockApi({ 'GET /api/v1/live': snapshot() })
    const user = userEvent.setup()
    page()
    await openGold(user)
    await user.click(screen.getByRole('button', { name: 'Buy 3 g, HAB, +₹60' }))
    const panel = screen.getByRole('complementary', { name: 'Trade details' })
    const stop = within(panel).getByLabelText('Stop')
    await user.clear(stop)
    await user.type(stop, '9830{Enter}')
    expect(stop).toHaveAttribute('aria-invalid', 'true')
    expect(within(panel).getByText(/^Must be below 9,?820$/)).toBeInTheDocument()
    expect(within(panel).getByRole('button', { name: 'Save' })).toBeDisabled()
    expect(posts(calls, 'PATCH')).toHaveLength(0)

    await user.click(within(panel).getByRole('button', { name: 'Cancel' }))
    expect(within(panel).getByLabelText('Stop')).toHaveValue('9,750')
  })

  it("shows the backend's own message when saving fails", async () => {
    mockApi({
      'GET /api/v1/live': snapshot(),
      'PATCH /api/v1/live/trades/gp-1/levels': reply(409, {
        detail: { code: 'STOP_WRONG_SIDE', message: 'The stop must be below the live price.' },
      }),
    })
    const user = userEvent.setup()
    page()
    await openGold(user)
    await user.click(screen.getByRole('button', { name: 'Buy 3 g, HAB, +₹60' }))
    const panel = screen.getByRole('complementary', { name: 'Trade details' })
    await user.clear(within(panel).getByLabelText('Target'))
    await user.type(within(panel).getByLabelText('Target'), '9950')
    await user.click(within(panel).getByRole('button', { name: 'Save' }))
    await toastText('Saving the stop and target failed. The stop must be below the live price.')
  })

  it('Move stop to entry from the row menu says so', async () => {
    const calls = mockApi({
      'GET /api/v1/live': snapshot([instrument({ last: 9860 })]),
      'PATCH /api/v1/live/trades/gp-1/levels': trade({ stop: 9800 }),
    })
    const user = userEvent.setup()
    page()
    await openGold(user)
    await user.click(screen.getByRole('button', { name: 'More for Buy 3 g, HAB' }))
    await user.click(screen.getByRole('menuitem', { name: 'Move stop to entry' }))
    await toastText(/^Stop moved to entry, 9,?800\./)
    expect(posts(calls, 'PATCH')[0]?.body).toEqual({ stop: 9800, target: 9900 })
  })

  it('Esc leaves an edit first, then closes the side panel', async () => {
    mockApi({ 'GET /api/v1/live': snapshot() })
    const user = userEvent.setup()
    page()
    await openGold(user)
    await user.click(screen.getByRole('button', { name: 'More for Buy 3 g, HAB' }))
    await user.click(screen.getByRole('menuitem', { name: 'Change stop or target' }))
    const panel = screen.getByRole('complementary', { name: 'Trade details' })
    await user.clear(within(panel).getByLabelText('Stop'))
    await user.type(within(panel).getByLabelText('Stop'), '9760')
    await user.keyboard('{Escape}')
    expect(within(panel).getByLabelText('Stop')).toHaveValue('9,750')
    await user.keyboard('{Escape}')
    expect(screen.queryByRole('complementary', { name: 'Trade details' })).not.toBeInTheDocument()
  })
})

describe('Live page: closing', () => {
  it('closes part of a trade from the row menu and says what stays open', async () => {
    const calls = mockApi({
      'GET /api/v1/live': snapshot(),
      'POST /api/v1/live/trades/gp-1/close': { accepted: ['gp-1'] },
    })
    const user = userEvent.setup()
    page()
    await openGold(user)
    await user.click(screen.getByRole('button', { name: 'More for Buy 3 g, HAB' }))
    await user.click(screen.getByRole('menuitem', { name: 'Close part' }))
    const dialog = screen.getByRole('dialog')
    await user.click(within(dialog).getByRole('button', { name: /^Close 1 g/ }))
    await toastText('Closing 1 g. 2 g stays open.')
    expect(posts(calls)[0]?.body).toEqual({ qty: 1 })
  })

  it('closes all trades of a tab and can pause their strategies, with progress until both are gone', async () => {
    const calls = mockApi({
      'GET /api/v1/live': snapshot([two()]),
      'POST /api/v1/live/instruments/MCX-GOLDPETAL/close-all': { accepted: ['gp-1', 'gp-2'] },
    })
    const user = userEvent.setup()
    page()
    await openGold(user)
    await user.click(screen.getByRole('button', { name: 'Close all 2 trades' }))
    const dialog = screen.getByRole('dialog', { name: 'Close all 2 Gold Petal trades?' })
    await user.click(within(dialog).getByRole('checkbox', { name: /Also pause .* for today/ }))
    await user.click(within(dialog).getByRole('button', { name: 'Close 2 trades' }))

    await waitFor(() => {
      expect(posts(calls)[0]?.body).toEqual({ pauseStrategies: true })
    })
    expect(await screen.findByRole('button', { name: 'Closing 0 of 2' })).toBeDisabled()

    const closedToday = [
      {
        tradeKey: 'gp-1',
        strategyName: 'HAB',
        side: 'buy' as const,
        qty: 3,
        pnl: 60,
        reason: 'manual' as const,
        closedAt: '2026-12-24T05:01:00Z',
      },
    ]
    push(snapshot([instrument({ trades: [two().trades[1] ?? trade()], closedToday })]))
    expect(await screen.findByRole('button', { name: 'Closing 1 of 2' })).toBeInTheDocument()

    push(
      snapshot([
        instrument({
          trades: [],
          bookedToday: 110,
          closedToday: [
            ...closedToday,
            {
              tradeKey: 'gp-2',
              strategyName: 'ORB',
              side: 'sell',
              qty: 2,
              pnl: 50,
              reason: 'manual',
              closedAt: '2026-12-24T05:01:00Z',
            },
          ],
        }),
      ]),
    )
    expect(await screen.findByText('No open trades in Gold Petal')).toBeInTheDocument()
    // one trade per snapshot: one toast each, the last one about ORB
    await toastText('Closed Sell 2 g, ORB. Booked +₹50.')
  })

  it('trades closed by you in one snapshot get one toast with the sum', async () => {
    mockApi({
      'GET /api/v1/live': snapshot([two()]),
      'POST /api/v1/live/instruments/MCX-GOLDPETAL/close-all': { accepted: ['gp-1', 'gp-2'] },
    })
    const user = userEvent.setup()
    page()
    await openGold(user)
    await user.click(screen.getByRole('button', { name: 'Close all 2 trades' }))
    await user.click(screen.getByRole('button', { name: 'Close 2 trades' }))
    await screen.findByRole('button', { name: 'Closing 0 of 2' })
    push(
      snapshot([
        instrument({
          trades: [],
          closedToday: [
            {
              tradeKey: 'gp-1',
              strategyName: 'HAB',
              side: 'buy',
              qty: 3,
              pnl: 60,
              reason: 'manual',
              closedAt: '2026-12-24T05:01:00Z',
            },
            {
              tradeKey: 'gp-2',
              strategyName: 'ORB',
              side: 'sell',
              qty: 2,
              pnl: 50,
              reason: 'manual',
              closedAt: '2026-12-24T05:01:00Z',
            },
          ],
        }),
      ]),
    )
    await toastText('Closed 2 Gold Petal trades. Booked +₹110.')
    // the trades stay on this page, under Closed today
    expect(screen.getByText('No open trades in Gold Petal')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Journal/ })).toBeNull()
  })

  it('a refused close-all shows the reason and sends nothing more', async () => {
    const calls = mockApi({
      'GET /api/v1/live': snapshot([two()]),
      'POST /api/v1/live/instruments/MCX-GOLDPETAL/close-all': reply(409, {
        detail: { code: 'MARKET_CLOSED', message: 'MCX is closed now.' },
      }),
    })
    const user = userEvent.setup()
    page()
    await openGold(user)
    await user.click(screen.getByRole('button', { name: 'Close all 2 trades' }))
    await user.click(screen.getByRole('button', { name: 'Close 2 trades' }))
    await toastText('Close all failed. MCX is closed now.')
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(posts(calls)).toHaveLength(1)
  })

  it('says when the close API is not built yet', async () => {
    mockApi({ 'GET /api/v1/live': snapshot() })
    const user = userEvent.setup()
    page()
    await openGold(user)
    await user.click(screen.getByRole('button', { name: 'Close Buy 3 g, HAB' }))
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Close trade' }))
    await toastText(
      'Close is not available yet. This backend version has no Live Trades API. Update and restart the backend.',
    )
  })

  it("a coded 404 is the backend's answer, not a missing API: its message is shown", async () => {
    mockApi({
      'GET /api/v1/live': snapshot(),
      'POST /api/v1/live/trades/gp-1/close': reply(404, {
        detail: { code: 'TRADE_NOT_FOUND', message: 'This trade is no longer open.' },
      }),
    })
    const user = userEvent.setup()
    page()
    await openGold(user)
    await user.click(screen.getByRole('button', { name: 'Close Buy 3 g, HAB' }))
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Close trade' }))
    await toastText('Close failed. This trade is no longer open.')
  })

  it('a rejected close keeps the trade open and offers Try again', async () => {
    mockApi({ 'GET /api/v1/live': snapshot() })
    const user = userEvent.setup()
    page()
    await openGold(user)
    await screen.findByRole('button', { name: 'Buy 3 g, HAB, +₹60' })
    push(
      snapshot([
        instrument({ trades: [trade({ status: 'close_failed', statusMessage: 'Broker said no.' })] }),
      ]),
    )
    await toastText('Buy 3 g, HAB is still open. Broker said no.')
    await user.click(screen.getByRole('button', { name: 'Try again' }))
    expect(screen.getByRole('dialog', { name: 'Close this trade?' })).toBeInTheDocument()
  })

  it('tells which level closed a trade, and when a strategy opens the first trade of a market', async () => {
    mockApi({ 'GET /api/v1/live': snapshot() })
    const user = userEvent.setup()
    page()
    await openGold(user)
    await screen.findByRole('button', { name: 'Buy 3 g, HAB, +₹60' })
    push(
      snapshot([
        instrument({
          trades: [],
          closedToday: [
            {
              tradeKey: 'gp-1',
              strategyName: 'HAB',
              side: 'buy',
              qty: 3,
              pnl: 300,
              reason: 'target',
              closedAt: '2026-12-24T05:02:00Z',
            },
          ],
        }),
      ]),
    )
    await toastText('Gold Petal: target hit on Buy 3 g, HAB. Booked +₹300.')

    push(
      snapshot([
        instrument({ trades: [], closedToday: [] }),
        instrument({
          instrumentId: 'FX-XAUUSD',
          name: 'XAU/USD',
          unit: 'oz',
          trades: [trade({ tradeKey: 'x-1', qty: 0.5 })],
        }),
      ]),
    )
    await toastText('XAU/USD: HAB bought 0.5 oz.')
    await user.click(screen.getByRole('button', { name: 'Open tab' }))
    expect(screen.getByRole('tab', { name: /XAU\/USD/, selected: true })).toBeInTheDocument()
  })
})

describe('Live page: tabs', () => {
  const silver = instrument({
    instrumentId: 'MCX-SILVERM',
    name: 'Silver Mini',
    unit: 'kg',
    trades: [trade({ tradeKey: 's-1', strategyName: 'ORB', qty: 1 })],
  })

  it('hiding a tab says its trades keep running, and Undo brings it back', async () => {
    mockApi({ 'GET /api/v1/live': snapshot([instrument(), silver]) })
    const user = userEvent.setup()
    page()
    await user.click(await screen.findByRole('button', { name: 'Hide Gold Petal tab' }))
    await toastText('Gold Petal tab hidden. Its 1 trade is still running.')
    expect(screen.queryByRole('tab', { name: /Gold Petal/ })).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Undo' }))
    expect(screen.getByRole('tab', { name: /Gold Petal/ })).toBeInTheDocument()
  })

  it('the + menu finds a hidden market and opens its tab again', async () => {
    mockApi({
      'GET /api/v1/live': snapshot([
        instrument(),
        silver,
        instrument({ instrumentId: 'MCX-CRUDE', name: 'Crude', trades: [] }),
      ]),
    })
    const user = userEvent.setup()
    page()
    await user.click(await screen.findByRole('button', { name: 'Hide Silver Mini tab' }))
    await user.click(screen.getByRole('button', { name: 'Open a tab' }))
    const menu = screen.getByRole('menu', { name: 'Open a tab' })
    expect(within(menu).getByText('Hidden, still trading')).toBeInTheDocument()
    expect(within(menu).getByText('No open trades')).toBeInTheDocument()

    await user.type(within(menu).getByRole('searchbox', { name: 'Find an instrument' }), 'zinc')
    expect(within(menu).getByText('No instrument matches that name')).toBeInTheDocument()
    await user.clear(within(menu).getByRole('searchbox'))
    await user.type(within(menu).getByRole('searchbox'), 'silv')
    await user.click(within(menu).getByRole('menuitem', { name: /Silver Mini/ }))
    expect(screen.getByRole('tab', { name: /Silver Mini/, selected: true })).toBeInTheDocument()
  })

  it('a filter shows one strategy and the sort button cycles its order', async () => {
    mockApi({ 'GET /api/v1/live': snapshot([two()]) })
    const user = userEvent.setup()
    page()
    await openGold(user)
    const bar = screen.getByRole('toolbar', { name: 'Filter by strategy' })
    await user.click(within(bar).getByRole('button', { name: /^ORB/ }))
    expect(screen.queryByRole('button', { name: /^Buy 3 g, HAB, / })).not.toBeInTheDocument()
    expect(within(bar).getByRole('button', { name: /^ORB/ })).toHaveAttribute('aria-pressed', 'true')
    await user.click(within(bar).getByRole('button', { name: /^All/ }))
    expect(screen.getByRole('button', { name: /^Buy 3 g, HAB, / })).toBeInTheDocument()

    const sort = within(bar).getByRole('button', { name: /^Sort: / })
    const first = sort.getAttribute('aria-label')
    await user.click(sort)
    expect(
      within(bar)
        .getByRole('button', { name: /^Sort: / })
        .getAttribute('aria-label'),
    ).not.toBe(first)
  })
})

describe('Live page: tab strip by keyboard and pointer', () => {
  const market = (id: string, name: string) =>
    instrument({
      instrumentId: id,
      name,
      trades: [trade({ tradeKey: `${id}-1`, strategyName: 'ORB', qty: 1 })],
    })
  const order = () => screen.getAllByRole('tab').map((tab) => tab.querySelector('.tab-name')?.textContent)

  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('arrows move focus, Alt+arrows move the tab, Alt+W hides it, Shift+F10 opens its menu', async () => {
    mockApi({ 'GET /api/v1/live': snapshot([instrument(), market('MCX-SILVERM', 'Silver Mini')]) })
    const user = userEvent.setup()
    page()
    const all = await screen.findByRole('tab', { name: /All live/ })
    all.focus()
    await user.keyboard('{ArrowRight}')
    expect(screen.getByRole('tab', { name: /^Gold Petal/ })).toHaveFocus()
    await user.keyboard('{ArrowLeft}{ArrowLeft}')
    expect(screen.getByRole('tab', { name: /^Silver Mini/ })).toHaveFocus()
    await user.keyboard('{Enter}')
    expect(screen.getByRole('tab', { name: /^Silver Mini/ })).toHaveAttribute('aria-selected', 'true')

    expect(order()).toEqual(['All live', 'Gold Petal', 'Silver Mini'])
    await user.keyboard('{Alt>}{ArrowLeft}{/Alt}')
    expect(order()).toEqual(['All live', 'Silver Mini', 'Gold Petal'])

    screen.getByRole('tab', { name: /^Silver Mini/ }).focus()
    await user.keyboard('{Shift>}{F10}{/Shift}')
    const menu = screen.getByRole('menu', { name: 'Tab' })
    expect(within(menu).getByRole('menuitem', { name: 'Close the trade' })).toBeInTheDocument()
    await user.click(within(menu).getByRole('menuitem', { name: /Move right/ }))
    expect(order()).toEqual(['All live', 'Gold Petal', 'Silver Mini'])

    screen.getByRole('tab', { name: /^Gold Petal/ }).focus()
    await user.keyboard('{Alt>}w{/Alt}')
    expect(screen.queryByRole('tab', { name: /^Gold Petal/ })).not.toBeInTheDocument()
    await toastText('Gold Petal tab hidden. Its 1 trade is still running.')
  })

  it('the tab menu can hide every other tab, or close all of its trades', async () => {
    mockApi({
      'GET /api/v1/live': snapshot([two(), market('MCX-SILVERM', 'Silver Mini'), market('MCX-ZINC', 'Zinc')]),
    })
    const user = userEvent.setup()
    page()
    fireEvent.contextMenu(await screen.findByRole('tab', { name: /^Zinc/ }))
    await user.click(screen.getByRole('menuitem', { name: 'Hide other tabs' }))
    expect(order()).toEqual(['All live', 'Zinc'])
    await toastText('2 tabs hidden. Their 3 trades are still running.')
    await user.click(screen.getByRole('button', { name: 'Undo' }))

    fireEvent.contextMenu(screen.getByRole('tab', { name: /^Gold Petal/ }))
    await user.click(screen.getByRole('menuitem', { name: 'Close all 2 trades' }))
    expect(screen.getByRole('dialog', { name: 'Close all 2 Gold Petal trades?' })).toBeInTheDocument()
    expect(screen.getByRole('tab', { name: /^Gold Petal/ })).toHaveAttribute('aria-selected', 'true')
  })

  it('a middle click hides a tab; dragging a tab moves it and is not taken as a click', async () => {
    mockApi({
      'GET /api/v1/live': snapshot([
        instrument(),
        market('MCX-SILVERM', 'Silver Mini'),
        market('MCX-ZINC', 'Zinc'),
      ]),
    })
    page()
    const gold = await screen.findByRole('tab', { name: /^Gold Petal/ })
    vi.spyOn(gold, 'offsetWidth', 'get').mockReturnValue(200)
    fireEvent.pointerDown(gold, { button: 0, clientX: 100, pointerType: 'mouse' })
    fireEvent.pointerMove(window, { clientX: 103 })
    expect(order()).toEqual(['All live', 'Gold Petal', 'Silver Mini', 'Zinc'])
    fireEvent.pointerMove(window, { clientX: 220 })
    expect(order()).toEqual(['All live', 'Silver Mini', 'Gold Petal', 'Zinc'])
    fireEvent.pointerUp(window)
    fireEvent.click(gold)
    expect(gold).toHaveAttribute('aria-selected', 'false')

    fireEvent(
      screen.getByRole('tab', { name: /^Zinc/ }),
      new MouseEvent('auxclick', { bubbles: true, button: 1 }),
    )
    expect(screen.queryByRole('tab', { name: /^Zinc/ })).not.toBeInTheDocument()
  })

  it('on a narrow desk the tabs that do not fit go under "N more"', async () => {
    vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockImplementation(function (this: HTMLElement) {
      return this.classList.contains('live-strip') ? 1000 : 0
    })
    const names = ['Gold Petal', 'Silver Mini', 'Zinc', 'Crude', 'Copper']
    mockApi({
      'GET /api/v1/live': snapshot(
        names.map((name, index) => (index ? market(`MCX-${String(index)}`, name) : instrument())),
      ),
    })
    const user = userEvent.setup()
    page()
    const more = await screen.findByRole('button', { name: /^2 more/ })
    expect(order()).toEqual(['All live', 'Gold Petal', 'Silver Mini', 'Zinc'])
    await user.click(more)
    const menu = screen.getByRole('menu', { name: 'More tabs' })
    await user.click(within(menu).getByRole('menuitem', { name: /^Copper/ }))
    // the chosen tab takes the last visible place, so the active tab is never hidden in the overflow
    expect(order()).toEqual(['All live', 'Gold Petal', 'Silver Mini', 'Copper'])
    expect(screen.getByRole('tab', { name: /^Copper/ })).toHaveAttribute('aria-selected', 'true')
  })
})

describe('Live page: a double click sends once', () => {
  it('Close trade and Save each send one request for two quick clicks', async () => {
    const calls = mockApi({
      'GET /api/v1/live': snapshot(),
      'POST /api/v1/live/trades/gp-1/close': { accepted: ['gp-1'] },
      'PATCH /api/v1/live/trades/gp-1/levels': trade({ stop: 9790 }),
    })
    const user = userEvent.setup()
    page()
    await openGold(user)
    await user.click(screen.getByRole('button', { name: 'Close Buy 3 g, HAB' }))
    const close = within(screen.getByRole('dialog')).getByRole('button', { name: 'Close trade' })
    fireEvent.click(close)
    fireEvent.click(close)
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    })
    expect(posts(calls)).toHaveLength(1)

    await user.click(screen.getByRole('button', { name: /^Buy 3 g, HAB, / }))
    const panel = screen.getByRole('complementary', { name: 'Trade details' })
    await user.clear(within(panel).getByLabelText('Stop'))
    await user.type(within(panel).getByLabelText('Stop'), '9790')
    const save = within(panel).getByRole('button', { name: 'Save' })
    fireEvent.click(save)
    fireEvent.click(save)
    await toastText('Saved. The new levels are live.')
    expect(posts(calls, 'PATCH')).toHaveLength(1)
  })
})
