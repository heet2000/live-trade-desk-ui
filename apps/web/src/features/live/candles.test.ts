import { describe, expect, it, vi } from 'vitest'

import {
  barStart,
  CandleBook,
  mergeNewest,
  withTrade,
  type Bar,
  type CandlePage,
  type Series,
  type Timeframe,
} from './candles'

/** Epoch seconds of a time in India. */
const ist = (s: string) => Date.parse(`${s}+05:30`) / 1000
const day = (s: string) => Date.parse(`${s}T00:00:00Z`) / 1000
const MCX = 540
const NSE = 555
const bar = (t: number, over: Partial<Bar> = {}): Bar => ({ t, o: 10, h: 12, l: 9, c: 11, v: 5, ...over })
const series = (bars: Bar[], over: Partial<Series> = {}): Series => ({
  bars,
  more: true,
  open: MCX,
  until: null,
  ...over,
})

describe('barStart', () => {
  it.each<[Timeframe, number, string, string]>([
    ['1m', MCX, '2026-12-28T09:00:59', '2026-12-28T09:00'],
    ['5m', MCX, '2026-12-28T09:04:59', '2026-12-28T09:00'],
    ['5m', MCX, '2026-12-28T09:05:00', '2026-12-28T09:05'],
    ['1h', NSE, '2026-12-28T10:14:59', '2026-12-28T09:15'],
    ['1h', NSE, '2026-12-28T10:15:00', '2026-12-28T10:15'],
    ['4h', MCX, '2026-12-28T23:29:00', '2026-12-28T21:00'],
    ['4h', NSE, '2026-12-28T15:29:00', '2026-12-28T13:15'],
    ['2h', NSE, '2026-12-28T09:10:00', '2026-12-28T07:15'], // before the open: the candle before it
  ])('%s from minute %i: %s is in the candle of %s', (tf, open, time, start) => {
    expect(barStart(ist(time), tf, open)).toBe(ist(`${start}:00`))
  })

  it('a day, a week and a month begin on their first trading date', () => {
    const t = ist('2026-12-30T10:00:00')
    expect(barStart(t, '1d', MCX, day('2026-12-29'))).toBe(day('2026-12-30'))
    expect(barStart(t, '1w', MCX, day('2026-12-28'))).toBe(day('2026-12-28'))
    expect(barStart(t, '1w', MCX, day('2026-12-21'))).toBe(day('2026-12-30'))
    expect(barStart(t, '1mo', MCX, day('2026-12-01'))).toBe(day('2026-12-01'))
    expect(barStart(ist('2027-01-04T09:00:00'), '1mo', MCX, day('2026-12-01'))).toBe(day('2027-01-04'))
    expect(barStart(t, '1w', MCX)).toBe(day('2026-12-30'))
  })
})

describe('withTrade', () => {
  const start = ist('2026-12-28T09:00:00')
  it('moves the running candle, begins the next, and drops an older trade', () => {
    const last = bar(start)
    expect(withTrade(last, { time: start + 30, price: 13, qty: 2 }, '1m', MCX)).toEqual(
      bar(start, { h: 13, c: 13, v: 7 }),
    )
    expect(withTrade(last, { time: start + 30, price: 8, qty: 0 }, '1m', MCX)).toEqual(
      bar(start, { l: 8, c: 8 }),
    )
    expect(withTrade(last, { time: start + 60, price: 8, qty: 2 }, '1m', MCX)).toEqual({
      t: start + 60,
      o: 8,
      h: 8,
      l: 8,
      c: 8,
      v: 2,
    })
    expect(withTrade(last, { time: start - 1, price: 8, qty: 2 }, '1m', MCX)).toBeNull()
  })
})

describe('mergeNewest', () => {
  it("takes the backend's finished candles, and keeps the running one's extremes and what is newer", () => {
    const old = series([bar(1), bar(2), bar(3, { h: 20, v: 9 }), bar(4)])
    const page = series([bar(2, { c: 10 }), bar(3, { l: 5 })], { more: true })
    const m = mergeNewest({ ...old, more: false }, page)
    expect(m.bars).toEqual([bar(1), bar(2, { c: 10 }), bar(3, { h: 20, l: 5, v: 9 }), bar(4)])
    expect(m.more).toBe(false) // the older candles are still there
  })
  it('never joins over a hole', () => {
    const page = series([bar(8), bar(9)])
    expect(mergeNewest(series([bar(1), bar(2)]), page)).toBe(page)
    expect(mergeNewest(undefined, page)).toBe(page)
  })
})

describe('CandleBook', () => {
  const t0 = ist('2026-12-28T09:00:00')
  const page = (tf: Timeframe, times: number[], more = false): CandlePage => ({
    instrumentId: 'X',
    timeframe: tf,
    candles: times.map((t) => [t, 10, 12, 9, 11, 5]),
    more,
    sessionOpen: MCX,
    current: true,
  })

  it('a trade moves every time frame that is loaded', async () => {
    const book = new CandleBook((tf) => Promise.resolve(page(tf, [tf === '1d' ? day('2026-12-28') : t0])))
    await book.load('1m')
    await book.load('1d')
    expect(book.trade({ time: t0 + 61, price: 15, qty: 1 }, '1m')).toMatchObject({ t: t0 + 60, o: 15 })
    expect(book.get('1m')?.bars).toHaveLength(2)
    expect(book.get('1d')?.bars).toMatchObject([{ h: 15, c: 15, v: 6 }])
    expect(book.trade({ time: t0, price: 15, qty: 1 }, '5m')).toBeNull() // not loaded
  })

  it('trades that came while the candles were on their way are in them, and counted once', async () => {
    const book = new CandleBook((tf) => Promise.resolve(page(tf, [t0])))
    const trades = [
      { time: t0 + 5, price: 14, qty: 1 },
      { time: t0 + 6, price: 13, qty: 1 },
    ]
    await book.load('1m', () => trades)
    expect(book.get('1m')?.bars).toEqual([bar(t0, { h: 14, c: 13 })]) // the backend's volume has them
  })

  it('loads each page once, puts older candles in front, and stops at the first', async () => {
    const fetchPage = vi.fn((tf: Timeframe, before: number | null) =>
      Promise.resolve(before === null ? page(tf, [t0], true) : page(tf, [t0 - 120, t0 - 60])),
    )
    const book = new CandleBook(fetchPage)
    await Promise.all([book.load('1m'), book.load('1m')])
    expect(fetchPage).toHaveBeenCalledTimes(1)
    expect(await Promise.all([book.older('1m'), book.older('1m')])).toEqual([2, 0])
    expect(book.get('1m')?.bars.map((b) => b.t)).toEqual([t0 - 120, t0 - 60, t0])
    expect(await book.older('1m')).toBe(0)
    expect(fetchPage).toHaveBeenCalledTimes(2)
    expect(await book.older('1h')).toBe(0)
  })

  it('a failed page can be asked for again', async () => {
    let n = 0
    const book = new CandleBook((tf) =>
      n++ ? Promise.resolve(page(tf, [t0])) : Promise.reject(new Error('down')),
    )
    await expect(book.load('1m')).rejects.toThrow('down')
    await book.load('1m')
    expect(book.get('1m')?.bars).toHaveLength(1)
  })
})
