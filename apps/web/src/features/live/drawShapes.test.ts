import { describe, expect, it } from 'vitest'

import type { Bar, Timeframe } from './candles'
import { indexOf, shapesOf, summary, timeAt, touches, type Shape, type View } from './drawShapes'
import { POINTS, type Mode, type Point } from './drawings'

const at = (s: string) => Date.parse(`${s}Z`) / 1000
const bar = (t: number, c = 100): Bar => ({ t, o: 100, h: c + 5, l: 90, c, v: 10 })
// 5 minute candles: the last two of one evening and the first three of the next morning (India)
const FIVE = [
  '2026-12-23T18:15',
  '2026-12-23T18:20',
  '2026-12-24T03:30',
  '2026-12-24T03:35',
  '2026-12-24T03:40',
]
const five = FIVE.map((s, i) => bar(at(s), 100 + i))
const days = ['2026-12-22', '2026-12-23', '2026-12-24'].map((s) => bar(at(`${s}T00:00`)))
const view = (bars = five, tf: Timeframe = '5m'): View => ({
  ...{ width: 800, height: 400, bars, tf, decimals: 1 },
  x: (i) => i * 10,
  y: (p) => 200 - p,
})
const draw = (tool: Mode, points: Point[], v = view(), text?: string) =>
  shapesOf({ tool, points, colour: 'info', ...(text === undefined ? {} : { text }) }, v)
const words = (s: Shape[]) => s.flatMap((x) => (x.k === 'label' ? x.lines : []))
const P = (i: number, p: number): Point => ({ t: timeAt(five, '5m', i), p })

describe('one moment in every time frame', () => {
  it('is the candle it belongs to, or the next one after a night', () => {
    expect(FIVE.map((s) => indexOf(five, '5m', at(s)))).toEqual([0, 1, 2, 3, 4])
    expect(indexOf(five, '5m', at('2026-12-24T03:37'))).toBe(3)
    expect(indexOf(five, '5m', at('2026-12-24T03:37:30'), true)).toBe(3.5)
    expect(indexOf(five, '5m', at('2026-12-24T00:00'))).toBe(2) // a day's date: that day's first candle
    expect(indexOf(days, '1d', at('2026-12-23T18:15'))).toBe(1)
    expect(indexOf(days, '1d', at('2026-12-24T03:35'))).toBe(2)
  })

  it('goes on after the newest candle and before the first one, there and back', () => {
    expect(timeAt(five, '5m', 7)).toBe(at('2026-12-24T03:55'))
    for (const i of [0, 2, 4, 7, 40]) expect(indexOf(five, '5m', timeAt(five, '5m', i))).toBe(i)
    expect(indexOf(five, '5m', timeAt(five, '5m', -3))).toBeCloseTo(-3)
    expect(indexOf(five, '5m', timeAt(five, '5m', 2.5), true)).toBeCloseTo(2.5)
    for (const i of [0, 2, 5]) expect(indexOf(days, '1mo', timeAt(days, '1mo', i))).toBe(i)
    expect(indexOf([], '5m', 5)).toBeNaN()
    expect(timeAt([], '5m', 5)).toBeNaN()
  })
})

describe('shapes', () => {
  it('a horizontal line goes over the whole chart, a ray to its end, an extended line to both', () => {
    expect(draw('level', [P(1, 150)])).toMatchObject([{ a: { x: 0, y: 50 }, b: { x: 800, y: 50 } }])
    expect(draw('vertical', [P(1, 150)])).toMatchObject([{ a: { x: 10, y: 0 }, b: { x: 10, y: 400 } }])
    const [ray] = draw('ray', [P(0, 100), P(4, 100)])
    expect(ray).toMatchObject({ a: { x: 0, y: 100 } })
    expect(ray?.k === 'line' && ray.b.x).toBeGreaterThan(800)
    const [both] = draw('extended', [P(3, 100), P(4, 101)])
    expect(both?.k === 'line' && [both.a.x < 0, both.b.x > 800]).toEqual([true, true])
  })

  it('Fibonacci counts from the second point back to the first', () => {
    expect(words(draw('fib', [P(0, 100), P(4, 200)]))).toEqual([
      ...['0 (200.0)', '0.236 (176.4)', '0.382 (161.8)', '0.5 (150.0)', '0.618 (138.2)', '0.786 (121.4)'],
      ...['1 (100.0)', '1.618 (38.2)'],
    ])
  })

  it('a position shows target, stop and risk against gain', () => {
    expect(words(draw('long', [P(0, 100), P(4, 95), P(4, 110)]))).toEqual([
      ...['Target 110.0 (+10.00%)', 'Buy 100.0, risk 1 : 2.00', 'Stop 95.0 (−5.00%)'],
    ])
    expect(words(draw('short', [P(0, 100), P(4, 100), P(4, 90)]))[1]).toBe('Sell 100.0, risk 1 : –')
  })

  it('a pattern names its points and gives the ratios of its legs', () => {
    const all = [P(0, 100), P(1, 200), P(2, 150), P(3, 175), P(4, 120)]
    expect(words(draw('pattern', all))).toEqual([
      ...['0.500', '0.500', '2.200', '0.800', 'X', 'A', 'B', 'C', 'D'],
    ])
    expect(words(draw('pattern', all.slice(0, 2)))).toEqual(['X', 'A']) // still being drawn
  })

  it('the range and the ruler say what is between two points', () => {
    expect(summary(five, '5m', 1, P(3, 0), P(1, 0))).toEqual([
      ...['3 candles', 'Change +3.0 (+3.00%)', 'High 108.0', 'Low 90.0', 'Volume 30'],
    ])
    expect(summary(five, '5m', 1, P(7, 0), P(9, 0))).toEqual(['No candles here'])
    expect(
      summary(
        five.map((b) => ({ ...b, v: 0 })),
        '5m',
        1,
        P(0, 0),
        P(0, 0),
      ),
    ).toHaveLength(4) // an index
    expect(words(draw('measure', [P(2, 100), P(4, 90)]))).toEqual(['−10.0 (−10.00%)', '2 candles, 10m'])
    expect(words(draw('measure', [P(1, 100), P(2, 110)]))).toEqual(['+10.0 (+10.00%)', '1 candle, 9h 10m'])
  })

  it('every tool draws something, and nothing without candles', () => {
    for (const tool of [...Object.keys(POINTS), 'measure', 'zoom'] as Mode[]) {
      const all = [P(0, 100), P(1, 200), P(2, 150), P(3, 175), P(4, 120)]
      expect(draw(tool, all, view(), 'x'), tool).not.toHaveLength(0)
      expect(draw(tool, all, view([])), tool).toHaveLength(0)
    }
  })
})

it('finds a drawing by its lines, words and small areas, not by the inside of a big one', () => {
  const box = draw('box', [P(0, 150), P(4, 50)]) // x 0 to 40, y 50 to 150
  expect(touches(box, { x: 20, y: 53 })).toBe(true)
  expect(touches(box, { x: 20, y: 100 })).toBe(false)
  expect(touches(draw('long', [P(0, 100), P(4, 50), P(4, 150)]), { x: 20, y: 75 })).toBe(true)
  expect(touches(draw('trend', [P(0, 100), P(4, 60)]), { x: 60, y: 160 })).toBe(false) // after its end
  expect(touches(draw('brush', [P(0, 100), P(2, 100), P(4, 60)]), { x: 30, y: 120 })).toBe(true)
  const text = draw('text', [P(0, 100)], view(), 'support')
  expect([touches(text, { x: 30, y: 100 }), touches(text, { x: 200, y: 100 })]).toEqual([true, false])
  expect(touches(draw('emoji', [P(2, 100)], view(), '🎯'), { x: 12, y: 100 })).toBe(true)
})
