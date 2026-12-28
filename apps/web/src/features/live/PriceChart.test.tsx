import { act, fireEvent, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { AutoscaleInfo } from 'lightweight-charts'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { useDisplaySettings } from '../../lib/displaySettings'
import { LIVE_CHANNEL, ticksChannel, useDesk, type LiveTick } from '@desk/live-stream'
import { FakeChart } from '../../test/fakeChart'
import { instrument, snapshot } from '../../test/liveData'
import { PLAN_B } from '../../test/strategyData'
import { mockApi, renderPage, reply } from '../../test/mockPage'
import type { ChartInstrument } from './chartApi'
import { TIMEFRAMES } from './candles'
import { savedView, useChartView } from './chartView'
import { LevelLayer } from './levelLayer'
import { LivePage } from './LivePage'
import { EMPTY_TABS, useTabs } from './tabs'

const NIFTY = 'NSE-NIFTY50-INDEX'
const START = Date.parse('2026-12-24T04:00:00Z') / 1000 // 9:30 in India
const listed = (over: Partial<ChartInstrument>): ChartInstrument => ({
  instrumentId: 'MCX-GOLDPETAL',
  name: 'Gold Petal',
  description: 'MCX',
  exchange: 'MCX',
  priceDecimals: 0,
  lastDay: '2026-12-24',
  last: 9805,
  prevClose: 9800,
  ...over,
})
const charts = [
  listed({}),
  listed({
    instrumentId: NIFTY,
    name: 'Nifty 50',
    exchange: 'NSE',
    priceDecimals: 2,
    last: 24100.5,
    prevClose: 24000,
  }),
]
const candles = (url: string, over = {}) => {
  const query = new URL(url, 'http://x').searchParams
  const before = query.get('before')
  const start = before ? Number(before) - 120 : START
  return {
    instrumentId: 'x',
    timeframe: query.get('timeframe'),
    candles: [0, 60].map((offset) => [start + offset, 100, 110, 90, 105, 7]),
    more: !before,
    sessionOpen: 555,
    current: true,
    ...over,
  }
}
const routes = (over: Record<string, unknown> = {}) => ({
  'GET /api/v1/live': snapshot([instrument({ trades: [] })]),
  'GET /api/v1/charts': charts,
  'GET /api/v1/charts/MCX-GOLDPETAL/candles': (url: string) => candles(url),
  [`GET /api/v1/charts/${NIFTY}/candles`]: (url: string) => candles(url),
  ...over,
})
const send = (id: string, ...ticks: Partial<LiveTick>[]) => {
  const all = ticks.map((tick) => ({ at: Date.now(), qty: 1, volume: 1, bid: null, ask: null, ...tick }))
  act(() => {
    useDesk
      .getState()
      .applyFrames([{ ch: ticksChannel(id), type: 'delta', data: { instrumentId: id, ticks: all } }])
  })
}
const drawn = (kind = 'candles') => FakeChart.last?.series[kind]?.data ?? []
const ready = (name: string) => screen.findByRole('img', { name })
/** A time frame that is not on the bar itself. */
const chooseTimeframe = async (name: string) => {
  await userEvent.click(screen.getByRole('button', { name: 'More' }))
  await userEvent.click(screen.getByRole('menuitemradio', { name }))
}
const fromTools = async (role: 'menuitem' | 'menuitemradio', name: string) => {
  await userEvent.click(screen.getByRole('button', { name: 'More tools' }))
  await userEvent.click(screen.getByRole(role, { name }))
}

beforeEach(() => {
  localStorage.clear()
  FakeChart.last = null
  useDesk.getState().reset()
  useTabs.setState({ ...EMPTY_TABS })
  useChartView.setState({ timeframe: '1m', style: 'candles' })
  useDisplaySettings.getState().setTimeZone('America/New_York')
})

describe('the live chart', () => {
  it('shows what a strategy trades while the engine has no price yet, else the first instrument', async () => {
    const strategies = [{ ...PLAN_B, instruments: ['NSE:NIFTY50-INDEX'] }]
    mockApi(routes({ 'GET /api/v1/live': snapshot([]), 'GET /api/v1/strategies': strategies }))
    const { unmount } = renderPage(<LivePage />)
    await ready('Nifty 50, 1m candles')
    unmount()
    mockApi(routes({ 'GET /api/v1/live': snapshot([]), 'GET /api/v1/strategies': [] }))
    renderPage(<LivePage />)
    await ready('Gold Petal, 1m candles')
  })

  it('a double click on the price scale fits the prices again, one on the candles does not', async () => {
    mockApi(routes())
    renderPage(<LivePage />)
    await ready('Gold Petal, 1m candles')
    const canvas = document.querySelector('.canvas')
    const series = FakeChart.last?.series.candles
    if (!canvas || !series) throw new Error('no chart')
    const own = { from: 90, to: 200 }
    series.range = own
    fireEvent.doubleClick(canvas, { clientX: 400 })
    expect(series.range).toBe(own)
    fireEvent.doubleClick(canvas, { clientX: 820 }) // the candles are 800 wide
    expect(series.range).toBe('auto')
  })

  /** The page with its chart; the candles are 800 wide and 400 high, the prices 60 wide. */
  const openChart = async () => {
    mockApi(routes())
    const { unmount } = renderPage(<LivePage />)
    await ready('Gold Petal, 1m candles')
    await waitFor(() => {
      expect(drawn()).toHaveLength(2)
    })
    const canvas = document.querySelector('.canvas')
    const chart = FakeChart.last
    const series = chart?.series.candles
    if (!canvas || !chart || !series) throw new Error('no chart')
    /** True: the chart library gets it. */
    const wheel = (x: number, y: number, more: WheelEventInit = {}) =>
      fireEvent.wheel(canvas, { clientX: x, clientY: y, deltaY: -100, ...more })
    return { chart, series, canvas, wheel, unmount }
  }

  it('the wheel on the prices zooms them and nothing else; elsewhere it stays with the library', async () => {
    const { chart, series, canvas, wheel, unmount } = await openChart()
    const time = chart.range
    for (const [x, y] of [
      [400, 100], // the candles
      [830, 420], // the corner under the prices
      [865, 100], // right of the prices
    ] as const)
      expect(wheel(x, y)).toBe(true)
    expect(series.range).toBe('auto')

    expect(wheel(830, 100)).toBe(false) // price 100 is at 100: the middle of 0 to 200
    const zoomed = series.priceScale().getVisibleRange()
    expect(zoomed.to - zoomed.from).toBeCloseTo(181, 0)
    expect(zoomed.to + zoomed.from).toBeCloseTo(200)
    expect(chart.range).toBe(time)
    wheel(830, 100, { deltaY: 3, deltaMode: WheelEvent.DOM_DELTA_LINE }) // Firefox counts lines
    const lines = series.priceScale().getVisibleRange()
    expect(lines.to - lines.from).toBeCloseTo(199.2, 0)
    expect(wheel(830, 100, { deltaY: 0, deltaX: 50 })).toBe(false) // sideways: the time stays too
    expect(series.range).toEqual(lines)

    // a tick, and what the page draws again with it, leave it as it is
    send('MCX-GOLDPETAL', { id: 1, time: START + 70, price: 190 })
    expect(series.range).toEqual(lines)

    unmount()
    expect(fireEvent.wheel(canvas, { clientX: 830, clientY: 100, deltaY: -100 })).toBe(true)
  })

  it('Reset view: the newest candles, and the prices fit again', async () => {
    const { chart, series, wheel } = await openChart()
    const newest = chart.range
    wheel(830, 100)
    chart.range = { from: 20, to: 40 }
    await fromTools('menuitem', 'Reset view')
    expect(series.range).toBe('auto')
    expect(chart.range).toBe(newest)
  })

  it('another time frame fits the prices again, another time zone changes nothing', async () => {
    const { series, wheel } = await openChart()
    wheel(830, 100)
    const zoomed = series.range
    act(() => {
      useDisplaySettings.getState().setTimeZone('Asia/Kolkata')
    })
    expect(series.range).toBe(zoomed)
    await chooseTimeframe('2m')
    await ready('Gold Petal, 2m candles')
    await waitFor(() => {
      expect(series.range).toBe('auto')
    })
  })

  it('shows candles without an open trade, and every tick moves them', async () => {
    mockApi(routes())
    renderPage(<LivePage />)
    await ready('Gold Petal, 1m candles')
    await waitFor(() => {
      expect(drawn()).toHaveLength(2)
    })
    send('MCX-GOLDPETAL', { id: 1, time: START + 70, price: 120 }, { id: 2, time: START + 125, price: 118 })
    expect(drawn()).toMatchObject([
      { time: START },
      { time: START + 60, high: 120, close: 120 },
      { time: START + 120, open: 118, close: 118 },
    ])
    expect(drawn('line').at(-1)).toMatchObject({ value: 118 })
    expect(drawn('volume').at(-1)).toMatchObject({ value: 1 })
  })

  it('Nifty has its own tab and its own live chart', async () => {
    mockApi(routes())
    renderPage(<LivePage />)
    await ready('Gold Petal, 1m candles')
    await userEvent.click(screen.getByRole('button', { name: 'Open a tab' }))
    await userEvent.click(await screen.findByRole('button', { name: /Nifty 50/ }))
    await ready('Nifty 50, 1m candles')
    expect(screen.getByRole('tab', { name: 'Nifty 50, 24,100.50' })).toBeInTheDocument()
    await waitFor(() => {
      expect(drawn()).toHaveLength(2)
    })
    expect(screen.getByRole('heading', { name: 'No strategy trades Nifty 50' })).toBeInTheDocument()
    // the next day: the change counts from the last close; an index has no volume
    send(NIFTY, { id: 1, time: START + 86_400, price: 24150.5, qty: 0, volume: null })
    expect(drawn().at(-1)).toMatchObject({ close: 24150.5 })
    expect(screen.getByRole('tab', { name: 'Nifty 50, 24,150.50' })).toBeInTheDocument()
    expect(screen.getByTestId('summary-total')).toHaveTextContent('24,150.50')
    expect(screen.getByText('Today').nextElementSibling).toHaveTextContent('▲ 50.00')
    // gold's ticks are not Nifty's
    send('MCX-GOLDPETAL', { id: 9, time: START + 90_000, price: 9900 })
    expect(drawn().at(-1)).toMatchObject({ close: 24150.5 })
  })

  it('every time frame can be chosen; the old candles stay until the new ones are here, then fade', async () => {
    let answer: (() => void) | undefined
    const slow = (url: string) =>
      url.includes('timeframe=1h')
        ? new Promise((resolve) => {
            answer = () => {
              resolve(candles(url))
            }
          })
        : candles(url)
    const real = routes()
    mockApi(real)
    const plain = globalThis.fetch
    vi.stubGlobal('fetch', async (url: string, init?: RequestInit) =>
      url.includes('candles') ? Response.json(await slow(url)) : plain(url, init),
    )
    renderPage(<LivePage />)
    const group = await screen.findByRole('group', { name: 'Time frame' })
    expect(
      within(group)
        .getAllByRole('button')
        .map((button) => button.textContent),
    ).toEqual(['1m', '5m', '15m', '1h', '4h', '1d', 'More'])
    await userEvent.click(within(group).getByRole('button', { name: 'More' }))
    expect(screen.getAllByRole('menuitemradio').map((option) => option.textContent)).toEqual([
      ...['2m', '3m', '10m', '30m', '2h', '3h', '1w', '1mo'],
    ])
    await userEvent.keyboard('{Escape}')
    await waitFor(() => {
      expect(drawn()).toHaveLength(2)
    })
    await userEvent.click(within(group).getByRole('button', { name: '1h' }))
    expect(within(group).getByRole('button', { name: '1h' })).toHaveAttribute('aria-pressed', 'true')
    expect(drawn()).toHaveLength(2)
    expect(FakeChart.last?.screenshots).toBe(0)
    await waitFor(() => {
      expect(answer).toBeDefined()
    })
    act(() => answer?.())
    await waitFor(() => {
      expect(FakeChart.last?.screenshots).toBe(1)
    })
    expect(document.querySelectorAll('.chart-fade')).toHaveLength(1)
    expect(savedView()).toEqual({ timeframe: '1h', style: 'candles' }) // for the next visit
  })

  it('candles first, a line when chosen', async () => {
    mockApi(routes())
    renderPage(<LivePage />)
    await ready('Gold Petal, 1m candles')
    const shown = () => ['candles', 'line'].filter((kind) => FakeChart.last?.series[kind]?.options.visible)
    expect(shown()).toEqual(['candles'])
    await fromTools('menuitemradio', 'Line')
    expect(shown()).toEqual(['line'])
    expect(savedView().style).toBe('line')
  })

  it('scrolling back loads older candles and keeps the place', async () => {
    mockApi(routes())
    renderPage(<LivePage />)
    await ready('Gold Petal, 1m candles')
    await waitFor(() => {
      expect(drawn()).toHaveLength(2)
    })
    const chart = FakeChart.last
    if (chart) chart.range = { from: 3, to: 50 }
    act(() => chart?.scroll({ from: 3, to: 50 }))
    await waitFor(() => {
      expect(drawn().map((point) => point.time)).toEqual([START - 120, START - 60, START, START + 60])
    })
    expect(chart?.range).toEqual({ from: 5, to: 52 })
  })

  it('the legend follows the crosshair', async () => {
    mockApi(routes())
    const { container } = renderPage(<LivePage />)
    await ready('Gold Petal, 1m candles')
    const legend = () => container.querySelector('.price-readout')
    await waitFor(() => {
      expect(legend()).toHaveTextContent('O 100 H 110 L 90 C 105')
    })
    send('MCX-GOLDPETAL', { id: 1, time: START + 70, price: 95 })
    expect(legend()).toHaveTextContent('C 95')
    act(() => FakeChart.last?.crosshair({ time: START }))
    expect(legend()).toHaveTextContent('C 105')
    act(() => FakeChart.last?.crosshair({}))
    expect(legend()).toHaveTextContent('C 95')
  })

  it('the cross follows the mouse, not the close of the candle', async () => {
    mockApi(routes())
    renderPage(<LivePage />)
    await ready('Gold Petal, 1m candles')
    expect(FakeChart.last?.options.crosshair).toMatchObject({ mode: 0 })
  })

  it('names the days in the chosen time zone, also where a month begins in UTC', async () => {
    mockApi(routes())
    renderPage(<LivePage />)
    await ready('Gold Petal, 1m candles')
    const label = (moment: string, type: number) => {
      const timeScale = FakeChart.last?.options.timeScale as {
        tickMarkFormatter: (time: number, type: number) => string
      }
      return timeScale.tickMarkFormatter(Date.parse(moment) / 1000, type)
    }
    await waitFor(() => {
      expect(label('2026-12-01T03:30:00Z', 1)).toBe('30 Nov') // 22:30 in New York
    })
    expect(label('2026-12-02T03:30:00Z', 2)).toBe('1 Dec')
    expect(label('2026-12-02T03:30:00Z', 3)).toBe('22:30')
    await userEvent.click(screen.getByRole('button', { name: '1d' }))
    await ready('Gold Petal, 1d candles')
    await waitFor(() => {
      expect(label('2026-12-01T00:00:00Z', 1)).toBe('Dec')
    })
    expect(label('2027-01-01T00:00:00Z', 0)).toBe('2027')
    expect(label('2026-12-02T00:00:00Z', 2)).toBe('2 Dec')
  })

  it('market closed and not logged in: past candles, and until when they are', async () => {
    mockApi(
      routes({
        'GET /api/v1/live': snapshot([]),
        'GET /api/v1/charts/MCX-GOLDPETAL/candles': (url: string) => candles(url, { current: false }),
      }),
    )
    renderPage(<LivePage />)
    expect(
      await screen.findByText(/^Candles up to Wed, 23 Dec 2026, 23:01. Log in to your broker/),
    ).toBeInTheDocument()
    expect(drawn()).toHaveLength(2)
    // ticks alone do not make up for the candles that are missing
    send('MCX-GOLDPETAL', { id: 1, time: START + 90_000, price: 120 })
    await chooseTimeframe('2m')
    await ready('Gold Petal, 2m candles')
    expect(await screen.findByText(/^Candles up to Wed, 23 Dec 2026, 23:01/)).toBeInTheDocument()
  })

  it('says when the candles cannot be loaded, and loads them again', async () => {
    let down = true
    mockApi(
      routes({
        'GET /api/v1/charts/MCX-GOLDPETAL/candles': (url: string) =>
          down ? reply(500, { detail: 'broken' }) : candles(url),
      }),
    )
    renderPage(<LivePage />)
    expect(await screen.findByText(/Could not load the chart/)).toBeInTheDocument()
    down = false
    await userEvent.click(screen.getByRole('button', { name: 'Load again' }))
    await waitFor(() => {
      expect(drawn()).toHaveLength(2)
    })
    expect(screen.queryByText(/Could not load the chart/)).toBeNull()
  })

  it('asks the backend again while ticks come, not while the market is quiet', async () => {
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] })
    try {
      const calls = mockApi(routes())
      renderPage(<LivePage />)
      await vi.waitFor(() => {
        // each time frame once
        expect(calls.filter((call) => call.url.includes('/candles'))).toHaveLength(TIMEFRAMES.length)
      })
      const minute = () => {
        act(() => {
          vi.advanceTimersByTime(60_000)
        })
        return calls.filter((call) => call.url.includes('/candles')).length
      }
      expect(minute()).toBe(TIMEFRAMES.length)
      send('MCX-GOLDPETAL', { id: 1, time: START + 70, price: 95 })
      expect(minute()).toBe(TIMEFRAMES.length + 1)
    } finally {
      vi.useRealTimers()
    }
  })
})

describe('trades and next entries on the chart', () => {
  const plan = {
    strategyId: 'any-strategy',
    strategyName: 'Breakout',
    side: 'buy' as const,
    price: 9850,
    trigger: 'candle_close' as const,
    candle: '5m',
    note: 'Checkpoint 10:30',
  }
  const live = (over: Parameters<typeof instrument>[0]) => ({
    'GET /api/v1/live': snapshot([instrument({ trades: [], ...over })]),
  })
  const lines = () => {
    const layer = FakeChart.last?.series.candles?.primitives.find((item) => item instanceof LevelLayer)
    return (layer?.lines ?? []).map((line) => [line.title, line.price])
  }
  const priceNow = (kind: string) =>
    (FakeChart.last?.series[kind]?.priceLines ?? []).map((line) => line.options.price)
  const news = (over: Parameters<typeof instrument>[0]) => {
    const data = snapshot([instrument({ trades: [], ...over })])
    act(() => {
      useDesk.getState().applyFrames([{ ch: LIVE_CHANNEL, type: 'snapshot', data }])
    })
  }

  it('draws the next entry, moves it with the backend, and takes it away again', async () => {
    mockApi(routes(live({ plannedEntries: [plan] })))
    renderPage(<LivePage />)
    await ready('Gold Petal, 1m candles')
    expect(lines()).toEqual([['Breakout buy above 9,850', 9850]])
    const words = screen.getByRole('list', { name: 'Next entries' })
    expect(words).toHaveTextContent('Buy above30 points up9,850Breakout, Checkpoint 10:30On 5m close')

    news({ plannedEntries: [{ ...plan, price: 9870 }] }) // the next checkpoint
    expect(lines()).toEqual([['Breakout buy above 9,870', 9870]])
    expect(words).toHaveTextContent('9,870')

    news({ plannedEntries: [] })
    expect(lines()).toEqual([])
    expect(screen.queryByRole('list', { name: 'Next entries' })).toBeNull()
  })

  it('shows the prices with the reason while new trades are held back', async () => {
    const entriesNote = 'No new trades now: trading is paused.'
    mockApi(routes(live({ plannedEntries: [{ ...plan, heldBack: true }], entriesNote })))
    renderPage(<LivePage />)
    await ready('Gold Petal, 1m candles')
    expect(lines()).toEqual([['Breakout buy above 9,850', 9850]])
    expect(screen.getByRole('list', { name: 'Next entries' })).toHaveTextContent('9,850')
    expect(screen.getByText(entriesNote)).toBeInTheDocument()
  })

  it('says why there is no entry price', async () => {
    const entriesNote = 'No entry price now. The next checkpoint is at 10:30.'
    mockApi(routes(live({ plannedEntries: [], entriesNote })))
    renderPage(<LivePage />)
    await ready('Gold Petal, 1m candles')
    expect(lines()).toEqual([])
    expect(screen.getByText('No entry price now.').parentElement).toHaveTextContent(entriesNote)
  })

  it('makes room on the price axis for the next entry', async () => {
    mockApi(routes(live({ plannedEntries: [plan] })))
    renderPage(<LivePage />)
    await ready('Gold Petal, 1m candles')
    const provider = FakeChart.last?.series.candles?.options.autoscaleInfoProvider as (
      candles: () => AutoscaleInfo,
    ) => AutoscaleInfo
    expect(provider(() => ({ priceRange: { minValue: 9780, maxValue: 9820 } })).priceRange).toEqual({
      minValue: 9780,
      maxValue: 9850,
    })
  })

  it('keeps the lines when the chart changes to a line', async () => {
    mockApi(routes(live({ plannedEntries: [plan] })))
    renderPage(<LivePage />)
    await ready('Gold Petal, 1m candles')
    await fromTools('menuitemradio', 'Line')
    expect(lines()).toEqual([['Breakout buy above 9,850', 9850]])
  })

  it('shows no next entry when the prices stopped: it may be an old one', async () => {
    mockApi(
      routes({
        'GET /api/v1/live': snapshot([instrument({ trades: [], plannedEntries: [plan] })], {
          feed: { status: 'stale', lastTickAt: null },
        }),
      }),
    )
    renderPage(<LivePage />)
    await ready('Gold Petal, 1m candles')
    expect(lines()).toEqual([])
    expect(screen.queryByRole('list', { name: 'Next entries' })).toBeNull()
  })

  it('an open trade is on the chart too, also on All live', async () => {
    mockApi(routes({ 'GET /api/v1/live': snapshot() }))
    renderPage(<LivePage />)
    await ready('Gold Petal, 1m candles')
    expect(lines()).toEqual([
      ['HAB buy +₹60', 9800],
      ['HAB stop 9,750', 9750],
      ['HAB target 9,900', 9900],
    ])
  })

  it('has one line at the price now: it moves with every tick, and goes along to the line chart', async () => {
    mockApi(routes())
    renderPage(<LivePage />)
    await ready('Gold Petal, 1m candles')
    expect(priceNow('candles')).toEqual([9820])
    // newer than the snapshot
    send('MCX-GOLDPETAL', { id: 1, at: Date.parse('2026-12-24T05:00:01Z'), time: START + 70, price: 9825 })
    expect(priceNow('candles')).toEqual([9825])
    await fromTools('menuitemradio', 'Line')
    expect(priceNow('line')).toEqual([9825])
    expect(priceNow('candles')).toEqual([])
  })
})

describe('savedView', () => {
  it('falls back to 5 minute candles', () => {
    expect(savedView()).toEqual({ timeframe: '5m', style: 'candles' })
    localStorage.setItem('desk.live.chart', '{"timeframe":"7m","style":"line"}')
    expect(savedView()).toEqual({ timeframe: '5m', style: 'line' })
    localStorage.setItem('desk.live.chart', '{broken')
    expect(savedView()).toEqual({ timeframe: '5m', style: 'candles' })
  })
})
