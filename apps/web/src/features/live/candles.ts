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
  '1h',
  '2h',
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
  '1h': 60,
  '2h': 120,
  '4h': 240,
}

/** Candles of a day or longer have a date, not a time: `t` is midnight UTC of the first trading day. */
export const isDaily = (tf: Timeframe) => MINUTES[tf] === undefined

/** Seconds from one candle to the next (a month: on average). */
export const stepOf = (tf: Timeframe) =>
  (MINUTES[tf] ?? { '1d': 1440, '1w': 10_080, '1mo': 43_830 }[tf as '1d' | '1w' | '1mo']) * 60

export interface Bar {
  /** Start, epoch seconds. */
  t: number
  o: number
  h: number
  l: number
  c: number
  v: number
}

export interface Series {
  /** Oldest first. */
  bars: Bar[]
  /** The backend has older ones. */
  more: boolean
  /** Minute of the day in India from which intraday candles are counted. */
  open: number
  /** Not logged in to FYERS: the backend's candles end with this one (the last download). Null: they are
   * up to date. */
  until: number | null
}

const IST = 19_800
const DAY = 86_400

const monday = (day: number) => {
  const n = Math.floor(day / DAY)
  return n - ((n + 3) % 7) // 1 January 1970 was a Thursday
}
const month = (day: number) => {
  const d = new Date(day * 1000)
  return d.getUTCFullYear() * 12 + d.getUTCMonth()
}

/** The start of the candle a trade at `time` (epoch s) belongs to. `last`: the newest candle's start. The
 * same rules as the backend's candles: counted from the session open, never across two days. */
export function barStart(time: number, tf: Timeframe, open: number, last?: number): number {
  const day = Math.floor((time + IST) / DAY) * DAY // midnight UTC of the date in India
  const step = MINUTES[tf]
  if (step === undefined) {
    if (last === undefined) return day
    const same =
      tf === '1w' ? monday(day) === monday(last) : tf === '1mo' ? month(day) === month(last) : day === last
    return same ? last : day // a week starts on its first trading day
  }
  const minute = Math.floor((time + IST - day) / 60)
  return day - IST + (open + Math.floor((minute - open) / step) * step) * 60
}

type Trade = Pick<LiveTick, 'time' | 'price' | 'qty'>

/** The candle after one more trade: the newest one changed, or a new one. Null: the trade is older. */
export function withTrade(last: Bar | undefined, t: Trade, tf: Timeframe, open: number): Bar | null {
  const start = barStart(t.time, tf, open, last?.t)
  if (last && start < last.t) return null
  if (!last || start > last.t) return { t: start, o: t.price, h: t.price, l: t.price, c: t.price, v: t.qty }
  return {
    ...last,
    h: Math.max(last.h, t.price),
    l: Math.min(last.l, t.price),
    c: t.price,
    v: last.v + t.qty,
  }
}

/** The newest page over the candles that are there: the backend is right about finished candles; the
 * running one also keeps what the ticks have shown since. */
export function mergeNewest(old: Series | undefined, page: Series): Series {
  const first = page.bars[0]
  const end = page.bars.at(-1)
  if (!old || !first || !end) return page
  const before = old.bars.filter((b) => b.t < first.t)
  // a hole between the two (the computer slept): only the new page is known to be complete
  if (before.length === old.bars.length) return page
  const after = old.bars.filter((b) => b.t > end.t)
  const running = old.bars.find((b) => b.t === end.t)
  const merged = running
    ? {
        ...end,
        h: Math.max(end.h, running.h),
        l: Math.min(end.l, running.l),
        v: Math.max(end.v, running.v),
      }
    : end
  return {
    ...page,
    bars: [...before, ...page.bars.slice(0, -1), merged, ...after],
    more: before.length ? old.more : page.more,
  }
}

export type FetchPage = (tf: Timeframe, before: number | null) => Promise<CandlePage>

const toSeries = (p: CandlePage): Series => ({
  bars: p.candles.map(([t, o, h, l, c, v]) => ({ t, o, h, l, c, v })),
  more: p.more,
  open: p.sessionOpen,
  until: p.current ? null : (p.candles.at(-1)?.[0] ?? null),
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

  get(tf: Timeframe): Series | undefined {
    return this.series.get(tf)
  }

  /** The newest page, over what is there. `trades`: the last ones this page has seen, oldest first; the
   * backend's answer can be some seconds older. */
  load(tf: Timeframe, trades: () => Trade[] = () => []): Promise<void> {
    return this.once(tf, async () => {
      const next = mergeNewest(this.series.get(tf), toSeries(await this.page(tf, null)))
      this.series.set(tf, next)
      for (const t of trades()) this.add(tf, next, t, true)
    })
  }

  /** One page further back. Resolves to how many candles came. */
  async older(tf: Timeframe): Promise<number> {
    const s = this.series.get(tf)
    const first = s?.bars[0]
    if (!s?.more || !first || this.loading.has(`${tf} older`)) return 0
    let n = 0
    await this.once(`${tf} older`, async () => {
      const p = toSeries(await this.page(tf, first.t))
      const now = this.series.get(tf)
      if (now?.bars[0]?.t !== first.t) return // replaced meanwhile
      n = p.bars.length
      this.series.set(tf, { ...now, bars: [...p.bars, ...now.bars], more: p.more })
    })
    return n
  }

  /** One trade into every time frame. Returns the changed or new candle of `shown`. */
  trade(t: Trade, shown: Timeframe): Bar | null {
    let out: Bar | null = null
    for (const [tf, s] of this.series) {
      const bar = this.add(tf, s, t, false)
      if (tf === shown) out = bar
    }
    return out
  }

  private add(tf: Timeframe, s: Series, t: Trade, seen: boolean): Bar | null {
    const last = s.bars.at(-1)
    const bar = withTrade(last, t, tf, s.open)
    if (!bar) return null
    if (last?.t === bar.t) s.bars[s.bars.length - 1] = seen ? { ...bar, v: last.v } : bar
    else s.bars.push(bar)
    return bar
  }

  private once(key: string, work: () => Promise<void>): Promise<void> {
    const running = this.loading.get(key) as Promise<void> | undefined
    if (running) return running
    const p = work().finally(() => this.loading.delete(key))
    this.loading.set(key, p)
    return p
  }
}
