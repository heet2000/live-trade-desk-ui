import { describe, expect, it } from 'vitest'

import type { Bar, Timeframe } from './candles'
import { indexOf, shapesOf, summary, timeAt, touches, type Shape, type View } from './drawShapes'
import { POINTS, type Mode, type Point } from './drawings'

const secondsAt = (text: string) => Date.parse(`${text}Z`) / 1000
const bar = (time: number, close = 100): Bar => ({
  time,
  open: 100,
  high: close + 5,
  low: 90,
  close,
  volume: 10,
})
// 5 minute candles: the last two of one evening and the first three of the next morning (India)
const FIVE = [
  '2026-12-23T18:15',
  '2026-12-23T18:20',
  '2026-12-24T03:30',
  '2026-12-24T03:35',
  '2026-12-24T03:40',
]
const five = FIVE.map((text, index) => bar(secondsAt(text), 100 + index))
const days = ['2026-12-22', '2026-12-23', '2026-12-24'].map((text) => bar(secondsAt(`${text}T00:00`)))
const view = (bars = five, timeframe: Timeframe = '5m'): View => ({
  ...{ width: 800, height: 400, bars, timeframe, decimals: 1 },
  x: (index) => index * 10,
  y: (price) => 200 - price,
})
const draw = (tool: Mode, points: Point[], base = view(), text?: string) =>
  shapesOf({ tool, points, colour: 'info', ...(text === undefined ? {} : { text }) }, base)
const words = (shapes: Shape[]) => shapes.flatMap((shape) => (shape.kind === 'label' ? shape.lines : []))
const pointAt = (index: number, price: number): Point => ({ time: timeAt(five, '5m', index), price })

describe('one moment in every time frame', () => {
  it('is the candle it belongs to, or the next one after a night', () => {
    expect(FIVE.map((text) => indexOf(five, '5m', secondsAt(text)))).toEqual([0, 1, 2, 3, 4])
    expect(indexOf(five, '5m', secondsAt('2026-12-24T03:37'))).toBe(3)
    expect(indexOf(five, '5m', secondsAt('2026-12-24T03:37:30'), true)).toBe(3.5)
    expect(indexOf(five, '5m', secondsAt('2026-12-24T00:00'))).toBe(2) // a day's date: that day's first candle
    expect(indexOf(days, '1d', secondsAt('2026-12-23T18:15'))).toBe(1)
    expect(indexOf(days, '1d', secondsAt('2026-12-24T03:35'))).toBe(2)
  })

  it('goes on after the newest candle and before the first one, there and back', () => {
    expect(timeAt(five, '5m', 7)).toBe(secondsAt('2026-12-24T03:55'))
    for (const index of [0, 2, 4, 7, 40]) expect(indexOf(five, '5m', timeAt(five, '5m', index))).toBe(index)
    expect(indexOf(five, '5m', timeAt(five, '5m', -3))).toBeCloseTo(-3)
    expect(indexOf(five, '5m', timeAt(five, '5m', 2.5), true)).toBeCloseTo(2.5)
    for (const index of [0, 2, 5]) expect(indexOf(days, '1mo', timeAt(days, '1mo', index))).toBe(index)
    expect(indexOf([], '5m', 5)).toBeNaN()
    expect(timeAt([], '5m', 5)).toBeNaN()
  })
})

describe('shapes', () => {
  it('a horizontal line goes over the whole chart, a ray to its end, an extended line to both', () => {
    expect(draw('level', [pointAt(1, 150)])).toMatchObject([
      { start: { x: 0, y: 50 }, end: { x: 800, y: 50 } },
    ])
    expect(draw('vertical', [pointAt(1, 150)])).toMatchObject([
      { start: { x: 10, y: 0 }, end: { x: 10, y: 400 } },
    ])
    const [ray] = draw('ray', [pointAt(0, 100), pointAt(4, 100)])
    expect(ray).toMatchObject({ start: { x: 0, y: 100 } })
    expect(ray?.kind === 'line' && ray.end.x).toBeGreaterThan(800)
    const [both] = draw('extended', [pointAt(3, 100), pointAt(4, 101)])
    expect(both?.kind === 'line' && [both.start.x < 0, both.end.x > 800]).toEqual([true, true])
  })

  it('Fibonacci counts from the second point back to the first', () => {
    expect(words(draw('fib', [pointAt(0, 100), pointAt(4, 200)]))).toEqual([
      ...['0 (200.0)', '0.236 (176.4)', '0.382 (161.8)', '0.5 (150.0)', '0.618 (138.2)', '0.786 (121.4)'],
      ...['1 (100.0)', '1.618 (38.2)'],
    ])
  })

  it('a position shows target, stop and risk against gain', () => {
    expect(words(draw('long', [pointAt(0, 100), pointAt(4, 95), pointAt(4, 110)]))).toEqual([
      ...['Target 110.0 (+10.00%)', 'Buy 100.0, risk 1 : 2.00', 'Stop 95.0 (−5.00%)'],
    ])
    expect(words(draw('short', [pointAt(0, 100), pointAt(4, 100), pointAt(4, 90)]))[1]).toBe(
      'Sell 100.0, risk 1 : –',
    )
  })

  it('a pattern names its points and gives the ratios of its legs', () => {
    const all = [pointAt(0, 100), pointAt(1, 200), pointAt(2, 150), pointAt(3, 175), pointAt(4, 120)]
    expect(words(draw('pattern', all))).toEqual([
      ...['0.500', '0.500', '2.200', '0.800', 'X', 'A', 'B', 'C', 'D'],
    ])
    expect(words(draw('pattern', all.slice(0, 2)))).toEqual(['X', 'A']) // still being drawn
  })

  it('the range and the ruler say what is between two points', () => {
    expect(summary(five, '5m', 1, pointAt(3, 0), pointAt(1, 0))).toEqual([
      ...['3 candles', 'Change +3.0 (+3.00%)', 'High 108.0', 'Low 90.0', 'Volume 30'],
    ])
    expect(summary(five, '5m', 1, pointAt(7, 0), pointAt(9, 0))).toEqual(['No candles here'])
    expect(
      summary(
        five.map((bar) => ({ ...bar, volume: 0 })),
        '5m',
        1,
        pointAt(0, 0),
        pointAt(0, 0),
      ),
    ).toHaveLength(4) // an index
    expect(words(draw('measure', [pointAt(2, 100), pointAt(4, 90)]))).toEqual([
      '−10.0 (−10.00%)',
      '2 candles, 10m',
    ])
    expect(words(draw('measure', [pointAt(1, 100), pointAt(2, 110)]))).toEqual([
      '+10.0 (+10.00%)',
      '1 candle, 9h 10m',
    ])
  })

  it('every tool draws something, and nothing without candles', () => {
    for (const tool of [...Object.keys(POINTS), 'measure', 'zoom'] as Mode[]) {
      const all = [pointAt(0, 100), pointAt(1, 200), pointAt(2, 150), pointAt(3, 175), pointAt(4, 120)]
      expect(draw(tool, all, view(), 'x'), tool).not.toHaveLength(0)
      expect(draw(tool, all, view([])), tool).toHaveLength(0)
    }
  })
})

it('finds a drawing by its lines, words and small areas, not by the inside of a big one', () => {
  const box = draw('box', [pointAt(0, 150), pointAt(4, 50)]) // x 0 to 40, y 50 to 150
  expect(touches(box, { x: 20, y: 53 })).toBe(true)
  expect(touches(box, { x: 20, y: 100 })).toBe(false)
  expect(touches(draw('long', [pointAt(0, 100), pointAt(4, 50), pointAt(4, 150)]), { x: 20, y: 75 })).toBe(
    true,
  )
  expect(touches(draw('trend', [pointAt(0, 100), pointAt(4, 60)]), { x: 60, y: 160 })).toBe(false) // after its end
  expect(touches(draw('brush', [pointAt(0, 100), pointAt(2, 100), pointAt(4, 60)]), { x: 30, y: 120 })).toBe(
    true,
  )
  const text = draw('text', [pointAt(0, 100)], view(), 'support')
  expect([touches(text, { x: 30, y: 100 }), touches(text, { x: 200, y: 100 })]).toEqual([true, false])
  expect(touches(draw('emoji', [pointAt(2, 100)], view(), '🎯'), { x: 12, y: 100 })).toBe(true)
})
