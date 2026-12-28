import type { components } from '@desk/api-client'
import type { LiveTick } from '@desk/live-stream'

export type Timeframe = components['schemas']['Candles']['timeframe']
export type CandlePage = components['schemas']['Candles']

/** The buttons, left to right. */
export const TIMEFRAMES: Timeframe[] = [
  '1m',
  '2m',
  '3m',
  '5m',
  '10m',
  '15m',
  '30m',
  '1h',
  '2h',
  '3h',
  '4h',
  '1d',
  '1w',
  '1mo',
]

const MINUTES: Partial<Record<Timeframe, number>> = {
  '1m': 1,
  '2m': 2,
  '3m': 3,
  '5m': 5,
  '10m': 10,
  '15m': 15,
  '30m': 30,
  '1h': 60,
  '2h': 120,
  '3h': 180,
  '4h': 240,
}

/** Candles of a day or longer have a date, not a time: `t` is midnight UTC of the first trading day. */
export const isDaily = (timeframe: Timeframe) => MINUTES[timeframe] === undefined

/** Seconds from one candle to the next (a month: on average). */
export const stepOf = (timeframe: Timeframe) =>
  (MINUTES[timeframe] ?? { '1d': 1440, '1w': 10_080, '1mo': 43_830 }[timeframe as '1d' | '1w' | '1mo']) * 60

export interface Bar {
  /** Start, epoch seconds. */
  time: number
  open: number
  high: number
  low: number
  close: number
  volume: number
}

export interface Series {
  /** Oldest first. */
  bars: Bar[]
  /** The backend has older ones. */
  more: boolean
  /** Minute of the day in India from which intraday candles are counted. */
  open: number
  /** Not logged in to the broker: the backend's candles end with this one (the last download). Null: they are
   * up to date. */
  until: number | null
}

const IST = 19_800
const DAY = 86_400

const monday = (day: number) => {
  const dayNumber = Math.floor(day / DAY)
  return dayNumber - ((dayNumber + 3) % 7) // 1 January 1970 was a Thursday
}
const month = (day: number) => {
  const date = new Date(day * 1000)
  return date.getUTCFullYear() * 12 + date.getUTCMonth()
}

/** The start of the candle a trade at `time` (epoch s) belongs to. `last`: the newest candle's start. The
 * same rules as the backend's candles: counted from the session open, never across two days. */
export function barStart(time: number, timeframe: Timeframe, open: number, last?: number): number {
  const day = Math.floor((time + IST) / DAY) * DAY // midnight UTC of the date in India
  const step = MINUTES[timeframe]
  if (step === undefined) {
    if (last === undefined) return day
    const same =
      timeframe === '1w'
        ? monday(day) === monday(last)
        : timeframe === '1mo'
          ? month(day) === month(last)
          : day === last
    return same ? last : day // a week starts on its first trading day
  }
  const minute = Math.floor((time + IST - day) / 60)
  return day - IST + (open + Math.floor((minute - open) / step) * step) * 60
}

type Trade = Pick<LiveTick, 'time' | 'price' | 'qty'>

/** The candle after one more trade: the newest one changed, or a new one. Null: the trade is older. */
export function withTrade(
  last: Bar | undefined,
  trade: Trade,
  timeframe: Timeframe,
  open: number,
): Bar | null {
  const start = barStart(trade.time, timeframe, open, last?.time)
  if (last && start < last.time) return null
  if (!last || start > last.time)
    return {
      time: start,
      open: trade.price,
      high: trade.price,
      low: trade.price,
      close: trade.price,
      volume: trade.qty,
    }
  return {
    ...last,
    high: Math.max(last.high, trade.price),
    low: Math.min(last.low, trade.price),
    close: trade.price,
    volume: last.volume + trade.qty,
  }
}

/** The newest page over the candles that are there: the backend is right about finished candles; the
 * running one also keeps what the ticks have shown since. */
export function mergeNewest(old: Series | undefined, page: Series): Series {
  const first = page.bars[0]
  const end = page.bars.at(-1)
  if (!old || !first || !end) return page
  const before = old.bars.filter((bar) => bar.time < first.time)
  // a hole between the two (the computer slept): only the new page is known to be complete
  if (before.length === old.bars.length) return page
  const after = old.bars.filter((bar) => bar.time > end.time)
  const running = old.bars.find((bar) => bar.time === end.time)
  const merged = running
    ? {
        ...end,
        high: Math.max(end.high, running.high),
        low: Math.min(end.low, running.low),
        volume: Math.max(end.volume, running.volume),
      }
    : end
  return {
    ...page,
    bars: [...before, ...page.bars.slice(0, -1), merged, ...after],
    more: before.length ? old.more : page.more,
  }
}

export type FetchPage = (timeframe: Timeframe, before: number | null) => Promise<CandlePage>

const toSeries = (page: CandlePage): Series => ({
  bars: page.candles.map(([time, open, high, low, close, volume]) => ({
    time,
    open,
    high,
    low,
    close,
    volume,
  })),
  more: page.more,
  open: page.sessionOpen,
  until: page.current ? null : (page.candles.at(-1)?.[0] ?? null),
})

/** The candles of one instrument in every time frame that was looked at. All of them follow the ticks, so
 * going back to one shows it at once and up to date. */
export class CandleBook {
  private readonly series = new Map<Timeframe, Series>()
  private readonly loading = new Map<string, Promise<unknown>>()
  private readonly page: FetchPage

  constructor(page: FetchPage) {
    this.page = page
  }

  get(timeframe: Timeframe): Series | undefined {
    return this.series.get(timeframe)
  }

  /** The newest page, over what is there. `trades`: the last ones this page has seen, oldest first; the
   * backend's answer can be some seconds older. */
  load(timeframe: Timeframe, trades: () => Trade[] = () => []): Promise<void> {
    return this.once(timeframe, async () => {
      const next = mergeNewest(this.series.get(timeframe), toSeries(await this.page(timeframe, null)))
      this.series.set(timeframe, next)
      for (const trade of trades()) this.add(timeframe, next, trade, true)
    })
  }

  /** One page further back. Resolves to how many candles came. */
  async older(timeframe: Timeframe): Promise<number> {
    const series = this.series.get(timeframe)
    const first = series?.bars[0]
    if (!series?.more || !first || this.loading.has(`${timeframe} older`)) return 0
    let added = 0
    await this.once(`${timeframe} older`, async () => {
      const page = toSeries(await this.page(timeframe, first.time))
      const now = this.series.get(timeframe)
      if (now?.bars[0]?.time !== first.time) return // replaced meanwhile
      added = page.bars.length
      this.series.set(timeframe, { ...now, bars: [...page.bars, ...now.bars], more: page.more })
    })
    return added
  }

  /** One trade into every time frame. Returns the changed or new candle of `shown`. */
  trade(trade: Trade, shown: Timeframe): Bar | null {
    let out: Bar | null = null
    for (const [timeframe, series] of this.series) {
      const bar = this.add(timeframe, series, trade, false)
      if (timeframe === shown) out = bar
    }
    return out
  }

  private add(timeframe: Timeframe, series: Series, trade: Trade, seen: boolean): Bar | null {
    const last = series.bars.at(-1)
    const bar = withTrade(last, trade, timeframe, series.open)
    if (!bar) return null
    if (last?.time === bar.time)
      series.bars[series.bars.length - 1] = seen ? { ...bar, volume: last.volume } : bar
    else series.bars.push(bar)
    return bar
  }

  private once(key: string, work: () => Promise<void>): Promise<void> {
    const running = this.loading.get(key) as Promise<void> | undefined
    if (running) return running
    const pending = work().finally(() => this.loading.delete(key))
    this.loading.set(key, pending)
    return pending
  }
}
