import { act, fireEvent, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { useDesk } from '@desk/live-stream'
import { FakeChart } from '../../test/fakeChart'
import { instrument } from '../../test/liveData'
import { mockApi, renderPage } from '../../test/mockPage'
import { useChartView } from './chartView'
import { movePoint } from './drawControl'
import { DrawLayer, type Scene } from './drawLayer'
import {
  followOtherTabs,
  NEW_SESSION,
  savedDrawings,
  savedOptions,
  useDrawings,
  type Drawing,
} from './drawings'
import PriceChart from './PriceChart'
import { ToastView } from '../../shared/ToastView'
import { useToast } from '../../shared/toastStore'

// The stand-in chart: a candle every 10 px from 0, the price is 200 - y. 30 candles of one minute.
const NIFTY = 'NSE-NIFTY50-INDEX'
const START = Date.parse('2026-12-24T04:00:00Z') / 1000
const asked: string[] = []
const page = (url: string) => {
  asked.push(url)
  const before = Number(new URL(url, 'http://x').searchParams.get('before'))
  const start = before ? before - 1800 : START
  return {
    ...{ instrumentId: 'x', timeframe: '1m', more: true, sessionOpen: 555, current: true },
    candles: Array.from({ length: 30 }, (_, index) => [start + 60 * index, 100, 110, 90, 105, 7]),
  }
}
const chartInstrument = (id: string, name: string) =>
  instrument({ instrumentId: id, name, trades: [], priceDecimals: 0 })
const show = async (id = NIFTY, name = 'Nifty 50') => {
  mockApi({ [`GET /api/v1/charts/${id}/candles`]: page })
  const view = renderPage(
    <>
      <PriceChart instrument={chartInstrument(id, name)} timeZone="Asia/Kolkata" />
      <ToastView />
    </>,
  )
  await waitFor(() => {
    expect(FakeChart.last?.series.candles?.data.length).toBeGreaterThan(0)
  })
  return view
}
const canvas = () => screen.getByRole('img')
const mouse = (type: string, x: number, y: number, over = {}) => {
  const event = new MouseEvent(type, { bubbles: true, cancelable: true, clientX: x, clientY: y, ...over })
  Object.assign(event, { isPrimary: true, pointerType: 'mouse' })
  act(() => {
    canvas().dispatchEvent(event)
  })
}
const click = (x: number, y: number) => {
  mouse('pointerdown', x, y)
  mouse('pointerup', x, y)
}
const pull = (...path: [number, number][]) => {
  path.forEach(([x, y], index) => {
    mouse(index ? 'pointermove' : 'pointerdown', x, y)
  })
  mouse('pointerup', ...(path.at(-1) ?? [0, 0]))
}
const tool = (name: string) => userEvent.click(screen.getByRole('button', { name }))
const openMore = () => userEvent.click(screen.getByRole('button', { name: /^More tools/ }))
/** A tool or a choice of the menu behind the last button. */
const fromMenu = async (name: string | RegExp) => {
  await openMore()
  await userEvent.click(
    screen.getByRole(/^(Reset|Zoom out|Remove)/.test(String(name)) ? 'menuitem' : 'menuitemradio', { name }),
  )
}
const kept = (id = NIFTY) => savedDrawings()[id] ?? []
const scene = () => {
  const layer = FakeChart.last?.series.candles?.primitives.find((item) => item instanceof DrawLayer)
  if (!layer) throw new Error('no drawings on the chart')
  layer.refresh()
  return (layer as unknown as { scene: Scene }).scene
}
const level = (price: number, over: Partial<Drawing> = {}): Drawing => ({
  ...{ id: `l${price}`, tool: 'level', points: [{ time: START, price }], colour: 'info' },
  ...over,
})
const start = (items: Drawing[]) => {
  act(() => {
    useDrawings.getState().put(NIFTY, items)
  })
}

beforeEach(() => {
  localStorage.clear()
  asked.length = 0
  useDesk.getState().reset()
  useToast.getState().dismiss()
  useChartView.setState({ timeframe: '1m', style: 'candles' })
  useDrawings.setState({ ...savedOptions(), ...NEW_SESSION, items: {}, kept: true })
})

describe('drawing on the chart', () => {
  it('a marked level is there again after the chart was closed, and only on its own instrument', async () => {
    const first = await show()
    await tool('Horizontal line')
    click(52, 90)
    expect(kept()).toMatchObject([
      { tool: 'level', points: [{ time: START + 300, price: 110 }], colour: 'info' },
    ])
    expect(screen.getByRole('button', { name: 'Cross' })).toHaveAttribute('aria-pressed', 'true')
    first.unmount()

    useDrawings.setState({ items: savedDrawings() }) // as a new visit starts
    const gold = await show('MCX-GOLDPETAL', 'Gold Petal')
    expect(scene().shapes).toEqual([])
    gold.unmount()
    await show()
    expect(scene().levels).toEqual([{ y: 90, text: '110', colour: 'info' }])
  })

  it('two clicks or one pull make a line; Esc gives up; the same place twice is one point', async () => {
    await show()
    await tool('Trend line')
    click(20, 100)
    click(20, 100)
    mouse('pointermove', 60, 80)
    expect(scene().shapes).toMatchObject([{ kind: 'line', start: { x: 20, y: 100 }, end: { x: 60, y: 80 } }])
    fireEvent.keyDown(document.body, { key: 'Escape' })
    expect(scene().shapes).toEqual([])
    click(20, 100)
    click(60, 80)
    expect(kept()[0]?.points).toEqual([
      { time: START + 120, price: 100 },
      { time: START + 360, price: 120 },
    ])
    await fromMenu('Fib retracement')
    pull([10, 100], [50, 50], [90, 50])
    expect(kept()[1]).toMatchObject({
      tool: 'fib',
      points: [{ price: 100 }, { time: START + 540, price: 150 }],
    })
  })

  it('a pattern takes five clicks, the brush one stroke', async () => {
    await show()
    await fromMenu('XABCD pattern')
    for (const [x, y] of [
      [0, 100],
      [20, 50],
      [40, 80],
      [60, 60],
    ] as const)
      click(x, y)
    expect(kept()).toEqual([])
    click(80, 120)
    expect(kept()[0]?.points).toHaveLength(5)
    await tool('Brush')
    pull([10, 100], [11, 100], [15, 90], [22, 85])
    expect(kept()[1]).toMatchObject({
      tool: 'brush',
      points: [{ time: START + 60 }, { time: START + 90 }, { time: START + 132 }],
    })
    await tool('Brush')
    click(10, 10) // no stroke
    expect(kept()).toHaveLength(2)
  })

  it('a short position comes with stop and target, which stay on their sides', async () => {
    await show()
    await fromMenu('Short position')
    click(20, 100)
    const [drawing] = kept()
    expect(drawing?.points).toEqual([
      { time: START + 120, price: 100 },
      { time: START + 1320, price: 148 },
      { time: START + 1320, price: 4 },
    ])
    if (!drawing) return
    expect(movePoint(drawing, 1, { time: START + 600, price: 90 }).points[1]).toEqual({
      time: START + 600,
      price: 100,
    })
    expect(
      movePoint(drawing, 2, { time: START + 600, price: 120 }).points.map((point) => point.time),
    ).toEqual([START + 120, START + 600, START + 600])
    expect(movePoint(drawing, 0, { time: START, price: 160 }).points[0]).toEqual({ time: START, price: 148 })
  })

  it('a text is typed on the chart, and can be changed', async () => {
    await show()
    await fromMenu('Text')
    click(30, 80)
    await userEvent.type(screen.getByRole('textbox', { name: 'Text on the chart' }), 'support{Enter}')
    expect(kept()).toMatchObject([{ tool: 'text', text: 'support', points: [{ price: 120 }] }])
    await userEvent.click(screen.getByRole('button', { name: 'Edit text' }))
    const box = screen.getByRole('textbox', { name: 'Text on the chart' })
    expect(box).toHaveValue('support')
    await userEvent.type(box, ' 1{Enter}')
    expect(kept()[0]?.text).toBe('support 1')
    await fromMenu('Text')
    click(90, 80)
    await userEvent.keyboard('{Escape}')
    expect(kept()).toHaveLength(1)
    expect(screen.getByRole('button', { name: 'Cross' })).toHaveAttribute('aria-pressed', 'true')
  })

  it('an emoji from the list', async () => {
    await show()
    await fromMenu('🚀')
    click(30, 80)
    expect(kept()).toMatchObject([{ tool: 'emoji', text: '🚀' }])
    expect(savedOptions().emoji).toBe('🚀')
  })

  it('a drawing is moved, recoloured and removed; Undo brings it back', async () => {
    await show()
    start([
      level(100, {
        tool: 'trend',
        points: [
          { time: START, price: 100 },
          { time: START + 600, price: 100 },
        ],
      }),
    ])
    const down = vi.fn()
    canvas().addEventListener('mousedown', down)
    pull([50, 100], [60, 90], [70, 80]) // two candles right, 20 up
    expect(kept()[0]?.points).toEqual([
      { time: START + 120, price: 120 },
      { time: START + 720, price: 120 },
    ])
    expect(scene().handles).toHaveLength(2)
    pull([120, 80], [100, 60]) // its right end alone
    expect(kept()[0]?.points).toEqual([
      { time: START + 120, price: 120 },
      { time: START + 600, price: 140 },
    ])
    await userEvent.click(screen.getByRole('button', { name: 'Red' }))
    expect(kept()[0]?.colour).toBe('neg')
    fireEvent.keyDown(document.body, { key: 'Delete' })
    expect(kept()).toEqual([])
    expect(screen.getByText('Drawing removed from Nifty 50.', { selector: '.toast *' })).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Undo' }))
    expect(kept()).toHaveLength(1)
  })

  it('locked: nothing moves or goes; hidden: nothing shows, until the next tool', async () => {
    await show()
    start([level(100), level(150)])
    await fromMenu('Lock all drawings')
    pull([50, 100], [50, 80])
    expect(kept()[0]?.points[0]?.price).toBe(100)
    await openMore()
    expect(screen.queryByRole('menuitem', { name: /^Remove all drawings/ })).toBeNull()
    await userEvent.keyboard('{Escape}')
    await fromMenu('Lock all drawings')
    await fromMenu('Hide all drawings')
    expect(scene().shapes).toEqual([])
    await tool('Trend line')
    expect(scene().shapes).toHaveLength(2)
    await fromMenu('Remove all drawings (2)')
    expect(kept()).toEqual([])
    expect(
      screen.getByText('2 drawings removed from Nifty 50.', { selector: '.toast *' }),
    ).toBeInTheDocument()
  })

  it('the magnet takes the nearest price of the candle; the tool stays when asked', async () => {
    await show()
    await fromMenu(/^Magnet/)
    await fromMenu('Stay in drawing mode')
    start([])
    act(() => {
      useDrawings.getState().pick('level')
    })
    click(50, 93) // 107: the close is 105, the high 110
    click(50, 20) // too far from the candle
    expect(kept().map((drawing) => drawing.points[0]?.price)).toEqual([105, 180])
    expect(useDrawings.getState().mode).toBe('level')
    expect(savedOptions()).toMatchObject({ magnet: true, stay: true })
  })

  it('measuring and zooming leave no drawing', async () => {
    await show()
    await tool('Measure')
    pull([20, 100], [50, 80])
    expect(scene().shapes.at(-1)).toMatchObject({ lines: ['+20 (+20.00%)', '3 candles, 3m'] })
    click(300, 300)
    expect(scene().shapes).toEqual([])
    await fromMenu('Zoom in')
    pull([20, 100], [100, 40])
    expect(FakeChart.last?.range).toEqual({ from: 1.5, to: 10.5 })
    expect(FakeChart.last?.series.candles?.range).toEqual({ from: 100, to: 160 })
    await fromMenu('Zoom out')
    expect(FakeChart.last?.range).toEqual({ from: 500, to: 600 }) // exactly as before
    expect(FakeChart.last?.series.candles?.range).toBe('auto')
    await openMore()
    expect(screen.queryByRole('menuitem', { name: 'Zoom out' })).toBeNull()
    await userEvent.keyboard('{Escape}')

    // prices that were set by hand come back too, and two zooms in are one zoom out
    const series = FakeChart.last?.series.candles
    if (series) series.range = { from: 50, to: 170 }
    for (let zooms = 0; zooms < 2; zooms++) {
      await fromMenu('Zoom in')
      pull([20, 100], [100, 40])
    }
    await fromMenu('Zoom out')
    expect(FakeChart.last?.range).toEqual({ from: 500, to: 600 })
    expect(series?.range).toEqual({ from: 50, to: 170 })
    await fromMenu('Zoom in')
    pull([20, 100], [100, 40])
    await fromMenu('Reset view')
    await openMore()
    expect(screen.queryByRole('menuitem', { name: 'Zoom out' })).toBeNull()
    expect(series?.range).toBe('auto')
    expect(kept()).toEqual([])
  })

  it('goes back for the candles a sloped line starts at', async () => {
    const points = [
      { time: START - 3000, price: 100 },
      { time: START + 60, price: 110 },
    ]
    localStorage.setItem(`desk.live.drawings.${NIFTY}`, JSON.stringify([level(1, { tool: 'trend', points })]))
    useDrawings.setState({ items: savedDrawings() })
    await show()
    await waitFor(() => {
      expect(FakeChart.last?.series.candles?.data[0]?.time).toBe(START - 3600)
    })
    expect(asked.filter((url) => url.includes('timeframe=1m') && url.includes('before'))).toHaveLength(2)
  })

  it('shows what another tab drew, and says when the browser cannot save', async () => {
    await show()
    const unfollow = followOtherTabs() // the app does this while somebody is signed in (drawingSync.ts)
    const key = `desk.live.drawings.${NIFTY}`
    act(() => {
      window.dispatchEvent(new StorageEvent('storage', { key, newValue: JSON.stringify([level(120)]) }))
    })
    expect(scene().levels).toHaveLength(1)
    const full = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('full')
    })
    start([level(130)])
    full.mockRestore()
    unfollow()
    expect(
      screen.getByText(/^This browser cannot save your drawings/, { selector: '.toast *' }),
    ).toBeInTheDocument()
    expect(scene().levels).toHaveLength(1)
  })

  it('has a name for every tool', async () => {
    await show()
    const names = within(screen.getByRole('toolbar', { name: 'Drawing tools' }))
      .getAllByRole('button')
      .map((button) => button.getAttribute('aria-label'))
    expect(names).toEqual(['Cross', 'Trend line', 'Horizontal line', 'Brush', 'Measure', 'More tools'])
    await fromMenu('Rectangle')
    // a tool of the menu shows on the button, so the bar always says which one is on
    expect(screen.getByRole('button', { name: 'More tools, now Rectangle' })).toHaveAttribute(
      'aria-pressed',
      'true',
    )
  })
})

it('broken or unknown saved drawings are left out', () => {
  const bad = [null, { id: 'x' }, level(1, { points: [] }), level(1, { colour: 'pink' as never })]
  const more = [level(1, { tool: 'toString' as never }), level(1, { tool: 'text' })]
  localStorage.setItem('desk.live.drawings.GOLD', JSON.stringify([...bad, ...more, level(5)]))
  localStorage.setItem('desk.live.drawings.NIFTY', '{broken')
  localStorage.setItem('desk.live.drawTools', 'null')
  expect(savedDrawings()).toEqual({ GOLD: [level(5)], NIFTY: [] })
  expect(savedOptions()).toMatchObject({ magnet: false, colour: 'info', emoji: '🎯' })
})
