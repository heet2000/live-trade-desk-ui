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
const ist = (text: string) => Date.parse(`${text}+05:30`) / 1000
const day = (text: string) => Date.parse(`${text}T00:00:00Z`) / 1000
const MCX = 540
const NSE = 555
const bar = (time: number, over: Partial<Bar> = {}): Bar => ({
  time,
  open: 10,
  high: 12,
  low: 9,
  close: 11,
  volume: 5,
  ...over,
})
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
    ['30m', NSE, '2026-12-28T09:44:59', '2026-12-28T09:15'],
    ['30m', MCX, '2026-12-28T09:30:00', '2026-12-28T09:30'],
    ['3h', NSE, '2026-12-28T12:15:00', '2026-12-28T12:15'],
    ['3h', MCX, '2026-12-28T23:54:59', '2026-12-28T21:00'],
    ['4h', MCX, '2026-12-28T23:29:00', '2026-12-28T21:00'],
    ['4h', NSE, '2026-12-28T15:29:00', '2026-12-28T13:15'],
    ['2h', NSE, '2026-12-28T09:10:00', '2026-12-28T07:15'], // before the open: the candle before it
  ])('%s from minute %i: %s is in the candle of %s', (timeframe, open, time, start) => {
    expect(barStart(ist(time), timeframe, open)).toBe(ist(`${start}:00`))
  })

  it('a day, a week and a month begin on their first trading date', () => {
    const time = ist('2026-12-30T10:00:00')
    expect(barStart(time, '1d', MCX, day('2026-12-29'))).toBe(day('2026-12-30'))
    expect(barStart(time, '1w', MCX, day('2026-12-28'))).toBe(day('2026-12-28'))
    expect(barStart(time, '1w', MCX, day('2026-12-21'))).toBe(day('2026-12-30'))
    expect(barStart(time, '1mo', MCX, day('2026-12-01'))).toBe(day('2026-12-01'))
    expect(barStart(ist('2027-01-04T09:00:00'), '1mo', MCX, day('2026-12-01'))).toBe(day('2027-01-04'))
    expect(barStart(time, '1w', MCX)).toBe(day('2026-12-30'))
  })
})

describe('withTrade', () => {
  const start = ist('2026-12-28T09:00:00')
  it('moves the running candle, begins the next, and drops an older trade', () => {
    const last = bar(start)
    expect(withTrade(last, { time: start + 30, price: 13, qty: 2 }, '1m', MCX)).toEqual(
      bar(start, { high: 13, close: 13, volume: 7 }),
    )
    expect(withTrade(last, { time: start + 30, price: 8, qty: 0 }, '1m', MCX)).toEqual(
      bar(start, { low: 8, close: 8 }),
    )
    expect(withTrade(last, { time: start + 60, price: 8, qty: 2 }, '1m', MCX)).toEqual({
      time: start + 60,
      open: 8,
      high: 8,
      low: 8,
      close: 8,
      volume: 2,
    })
    expect(withTrade(last, { time: start - 1, price: 8, qty: 2 }, '1m', MCX)).toBeNull()
  })
})

describe('mergeNewest', () => {
  it("takes the backend's finished candles, and keeps the running one's extremes and what is newer", () => {
    const old = series([bar(1), bar(2), bar(3, { high: 20, volume: 9 }), bar(4)])
    const page = series([bar(2, { close: 10 }), bar(3, { low: 5 })], { more: true })
    const merged = mergeNewest({ ...old, more: false }, page)
    expect(merged.bars).toEqual([
      bar(1),
      bar(2, { close: 10 }),
      bar(3, { high: 20, low: 5, volume: 9 }),
      bar(4),
    ])
    expect(merged.more).toBe(false) // the older candles are still there
  })
  it('never joins over a hole', () => {
    const page = series([bar(8), bar(9)])
    expect(mergeNewest(series([bar(1), bar(2)]), page)).toBe(page)
    expect(mergeNewest(undefined, page)).toBe(page)
  })
})

describe('CandleBook', () => {
  const start = ist('2026-12-28T09:00:00')
  const page = (timeframe: Timeframe, times: number[], more = false): CandlePage => ({
    instrumentId: 'X',
    timeframe,
    candles: times.map((time) => [time, 10, 12, 9, 11, 5]),
    more,
    sessionOpen: MCX,
    current: true,
  })

  it('a trade moves every time frame that is loaded', async () => {
    const book = new CandleBook((timeframe) =>
      Promise.resolve(page(timeframe, [timeframe === '1d' ? day('2026-12-28') : start])),
    )
    await book.load('1m')
    await book.load('1d')
    expect(book.trade({ time: start + 61, price: 15, qty: 1 }, '1m')).toMatchObject({
      time: start + 60,
      open: 15,
    })
    expect(book.get('1m')?.bars).toHaveLength(2)
    expect(book.get('1d')?.bars).toMatchObject([{ high: 15, close: 15, volume: 6 }])
    expect(book.trade({ time: start, price: 15, qty: 1 }, '5m')).toBeNull() // not loaded
  })

  it('trades that came while the candles were on their way are in them, and counted once', async () => {
    const book = new CandleBook((timeframe) => Promise.resolve(page(timeframe, [start])))
    const trades = [
      { time: start + 5, price: 14, qty: 1 },
      { time: start + 6, price: 13, qty: 1 },
    ]
    await book.load('1m', () => trades)
    expect(book.get('1m')?.bars).toEqual([bar(start, { high: 14, close: 13 })]) // the backend's volume has them
  })

  it('loads each page once, puts older candles in front, and stops at the first', async () => {
    const fetchPage = vi.fn((timeframe: Timeframe, before: number | null) =>
      Promise.resolve(
        before === null ? page(timeframe, [start], true) : page(timeframe, [start - 120, start - 60]),
      ),
    )
    const book = new CandleBook(fetchPage)
    await Promise.all([book.load('1m'), book.load('1m')])
    expect(fetchPage).toHaveBeenCalledTimes(1)
    expect(await Promise.all([book.older('1m'), book.older('1m')])).toEqual([2, 0])
    expect(book.get('1m')?.bars.map((bar) => bar.time)).toEqual([start - 120, start - 60, start])
    expect(await book.older('1m')).toBe(0)
    expect(fetchPage).toHaveBeenCalledTimes(2)
    expect(await book.older('1h')).toBe(0)
  })

  it('a failed page can be asked for again', async () => {
    let requests = 0
    const book = new CandleBook((timeframe) =>
      requests++ ? Promise.resolve(page(timeframe, [start])) : Promise.reject(new Error('down')),
    )
    await expect(book.load('1m')).rejects.toThrow('down')
    await book.load('1m')
    expect(book.get('1m')?.bars).toHaveLength(1)
  })
})
