import {
  CandlestickSeries,
  createChart,
  CrosshairMode,
  HistogramSeries,
  LineSeries,
  TickMarkType,
  type IChartApi,
  type ISeriesApi,
  type LogicalRange,
  type UTCTimestamp,
} from 'lightweight-charts'
import { useCallback, useEffect, useRef, useState } from 'react'

import { errorMessage } from '@desk/api-client'
import { useDesk, type LiveInstrument } from '@desk/live-stream'
import { useUi } from '../../lib/ui'
import { price, signed } from './model'
import { fetchCandles } from './chartApi'
import { CandleBook, isDaily, TIMEFRAMES, type Bar, type Timeframe } from './candles'
import { useChartView, type ChartStyle } from './chartView'
import { DrawControl } from './drawControl'
import { DrawOver, DrawTools } from './DrawTools'

/** Load older candles when fewer than this are left of the screen. */
const NEAR_THE_START = 80
/** Empty candles between the newest one and the price scale. */
const RIGHT_GAP = 6
/** While ticks come, the backend's own candles replace ours this often. */
const REFRESH_MS = 60_000
const FADE_MS = 280
/** At most this many pages back to reach the start of an old drawing. */
const PAGES_BACK = 10

interface Parts {
  chart: IChartApi
  candles: ISeriesApi<'Candlestick'>
  line: ISeriesApi<'Line'>
  volume: ISeriesApi<'Histogram'>
}

const at = (t: number) => t as UTCTimestamp

/** The theme's colours as the canvas can read them (it does not know var() or light-dark()). */
function colours(el: HTMLElement) {
  const probe = document.createElement('i')
  el.append(probe)
  const read = (name: string) => {
    probe.style.color = `var(--${name})`
    return getComputedStyle(probe).color
  }
  const c = {
    bg: read('bg'),
    text: read('text-2'),
    grid: read('border-soft'),
    border: read('border'),
    cross: read('muted'),
    pos: read('pos'),
    neg: read('neg'),
    info: read('info'),
    act: read('act'),
    ink: read('text'),
    panel: read('panel'),
    volume: read('border-strong'),
  }
  probe.remove()
  return c
}

function formats(tf: Timeframe, tz: string) {
  const timeZone = isDaily(tf) ? 'UTC' : tz // a daily candle is a date, the same everywhere
  const f = (o: Intl.DateTimeFormatOptions) => {
    const x = new Intl.DateTimeFormat('en-GB', { timeZone, hourCycle: 'h23', ...o })
    return (t: number) => x.format(t * 1000)
  }
  const year = f({ year: 'numeric' })
  const month = f({ month: 'short' })
  const day = f({ day: 'numeric', month: 'short' })
  const time = f({ hour: '2-digit', minute: '2-digit' })
  const full = f({
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    ...(isDaily(tf) ? {} : { hour: '2-digit', minute: '2-digit' }),
  })
  return {
    full,
    mark: (t: number, type: TickMarkType) =>
      type === TickMarkType.Time || type === TickMarkType.TimeWithSeconds
        ? time(t)
        : !isDaily(tf) || type === TickMarkType.DayOfMonth
          ? day(t) // the library's months begin in UTC: in New York it can still be the 30th
          : type === TickMarkType.Month
            ? month(t)
            : year(t),
  }
}

const calm = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches

/** The chart as it was, on top of the new one, fading out: one time frame flows into the next. */
function fadeFrom(chart: IChartApi, box: HTMLElement) {
  box.querySelectorAll('.lv-fade').forEach((x) => {
    x.remove()
  })
  if (calm()) return
  const old = chart.takeScreenshot()
  old.className = 'lv-fade'
  old.setAttribute('aria-hidden', 'true')
  box.append(old)
  const run = old.animate([{ opacity: 1 }, { opacity: 0 }], {
    duration: FADE_MS,
    easing: 'ease-out',
    fill: 'forwards',
  })
  run.onfinish = () => {
    old.remove()
  }
}

/** Live candles or a line of one instrument, from the backend's history and every tick since. */
export default function PriceChart({ inst, tz }: { inst: LiveInstrument; tz: string }) {
  const { instrumentId: id, name, priceDecimals: decimals } = inst
  const theme = useUi((s) => s.theme)
  const { timeframe, style, set } = useChartView()
  const box = useRef<HTMLDivElement>(null)
  const parts = useRef<Parts | null>(null)
  const draw = useRef<DrawControl | null>(null)
  const [book] = useState(() => new CandleBook((tf, before) => fetchCandles(id, tf, before)))
  /** What is drawn now: the chosen time frame once its candles are here. */
  const shown = useRef<Timeframe | null>(null)
  const wanted = useRef(timeframe)
  const [ready, setReady] = useState<Timeframe | null>(null)
  const [failed, setFailed] = useState<{ tf: Timeframe; why: string } | null>(null)
  const [until, setUntil] = useState<number | null>(null)
  const [last, setLast] = useState<Bar | null>(null)
  const [hover, setHover] = useState<Bar | null>(null)
  const [attempt, setAttempt] = useState(0)
  const error = failed?.tf === timeframe && ready !== timeframe ? failed.why : null
  const busy = ready !== timeframe && error === null

  /** All candles of `tf` into the chart. */
  const fill = useCallback(
    (tf: Timeframe) => {
      const p = parts.current
      const s = book.get(tf)
      if (!p || !s) return
      p.candles.setData(s.bars.map((b) => ({ time: at(b.t), open: b.o, high: b.h, low: b.l, close: b.c })))
      p.line.setData(s.bars.map((b) => ({ time: at(b.t), value: b.c })))
      p.volume.setData(s.bars.map((b) => ({ time: at(b.t), value: b.v })))
      setLast(s.bars.at(-1) ?? null)
      setUntil(s.until)
    },
    [book],
  )

  const trades = useCallback(() => useDesk.getState().ticks[id]?.trades ?? [], [id])

  /** One page of older candles in front, at the same place. */
  const back = useCallback(
    async (tf: Timeframe) => {
      const n = await book.older(tf)
      const scale = parts.current?.chart.timeScale()
      const now = scale?.getVisibleLogicalRange()
      if (!n || shown.current !== tf || !scale || !now) return 0
      fill(tf)
      scale.setVisibleLogicalRange({ from: now.from + n, to: now.to + n })
      return n
    },
    [book, fill],
  )

  /** The candles back to the start of the drawings that reach into the chart. */
  const reach = useCallback(
    async (tf: Timeframe) => {
      for (let i = 0; i < PAGES_BACK; i++) {
        const first = book.get(tf)?.bars[0]?.t
        if (first === undefined || shown.current !== tf || draw.current?.oldest(first) == null) return
        if (!(await back(tf).catch(() => 0))) return
      }
    },
    [book, back],
  )

  // ------------------------------------------------------------ the chart itself, once
  useEffect(() => {
    const el = box.current
    if (!el) return
    const chart = createChart(el, {
      autoSize: true,
      rightPriceScale: { borderVisible: false },
      timeScale: { borderVisible: false, rightOffset: RIGHT_GAP, barSpacing: 8, minBarSpacing: 1 },
    })
    const p: Parts = {
      chart,
      volume: chart.addSeries(HistogramSeries, {
        priceScaleId: '',
        priceFormat: { type: 'volume' },
        lastValueVisible: false,
        priceLineVisible: false,
      }),
      candles: chart.addSeries(CandlestickSeries),
      line: chart.addSeries(LineSeries, { lineWidth: 2 }),
    }
    p.volume.priceScale().applyOptions({ scaleMargins: { top: 0.84, bottom: 0 } })
    parts.current = p

    chart.subscribeCrosshairMove((m) => {
      const bars = shown.current ? book.get(shown.current)?.bars : undefined
      setHover(bars?.find((b) => b.t === m.time) ?? null)
    })
    const onRange = (range: LogicalRange | null) => {
      const tf = shown.current
      if (!tf || !range || range.from > NEAR_THE_START) return
      back(tf).catch(() => undefined) // the next move of the chart tries again
    }
    chart.timeScale().subscribeVisibleLogicalRangeChange(onRange)
    const control = new DrawControl(
      el,
      chart,
      p.candles,
      id,

      () => {
        const tf = shown.current
        const bars = tf && book.get(tf)?.bars
        return tf && bars ? { tf, bars, line: useChartView.getState().style === 'line' } : null
      },
    )
    draw.current = control
    return () => {
      control.stop()
      draw.current = null
      parts.current = null
      shown.current = null
      chart.remove()
    }
  }, [book, back, id])

  // ------------------------------------------------------------ colours, decimals
  useEffect(() => {
    const p = parts.current
    if (!p || !box.current) return
    const c = colours(box.current)
    p.chart.applyOptions({
      layout: { background: { color: c.bg }, textColor: c.text, fontFamily: 'Inter, system-ui, sans-serif' },
      grid: { vertLines: { color: c.grid }, horzLines: { color: c.grid } },
      // the price line follows the mouse; the library's own default pulls it to the candle's close
      crosshair: { mode: CrosshairMode.Normal, vertLine: { color: c.cross }, horzLine: { color: c.cross } },
    })
    const priceFormat = {
      type: 'price' as const,
      precision: decimals,
      minMove: 10 ** -decimals,
    }
    p.candles.applyOptions({
      upColor: c.pos,
      downColor: c.neg,
      borderUpColor: c.pos,
      borderDownColor: c.neg,
      wickUpColor: c.pos,
      wickDownColor: c.neg,
      priceFormat,
    })
    p.line.applyOptions({ color: c.info, priceFormat })
    p.volume.applyOptions({ color: c.volume })
    if (draw.current) {
      draw.current.name = name
      draw.current.decimals = decimals
      draw.current.layer.colours = { ...c, text: c.ink }
      draw.current.layer.refresh()
    }
  }, [theme, name, decimals])

  // ------------------------------------------------------------ candles or line
  const drawn = useRef<ChartStyle | null>(null)
  useEffect(() => {
    const p = parts.current
    if (!p) return
    if (drawn.current && drawn.current !== style && box.current) fadeFrom(p.chart, box.current)
    drawn.current = style
    p.candles.applyOptions({ visible: style === 'candles' })
    p.line.applyOptions({ visible: style === 'line' })
  }, [style])

  // ------------------------------------------------------------ the time frame
  useEffect(() => {
    wanted.current = timeframe
    const change = () => {
      const p = parts.current
      const el = box.current
      if (!p || !el || wanted.current !== timeframe) return
      const scale = p.chart.timeScale()
      // keep the place: at the newest candle, or around the same moment
      const middle =
        shown.current && scale.scrollPosition() < -1 ? scale.coordinateToTime(scale.width() / 2) : null
      if (shown.current) fadeFrom(p.chart, el)
      draw.current?.zoomOut()
      shown.current = timeframe
      const f = formats(timeframe, tz)
      p.chart.applyOptions({
        localization: { timeFormatter: (t: UTCTimestamp) => f.full(t) },
        timeScale: { timeVisible: !isDaily(timeframe), tickMarkFormatter: f.mark },
      })
      fill(timeframe)
      const bars = book.get(timeframe)?.bars ?? []
      const i = middle === null ? -1 : bars.findIndex((b) => b.t >= Number(middle))
      scale.scrollToPosition(
        i > 0 ? i - bars.length + scale.width() / scale.options().barSpacing / 2 : RIGHT_GAP,
        false,
      )
      setHover(null)
      setReady(timeframe)
      setFailed(null)
      void reach(timeframe)
    }
    // not here yet: the old candles stay until the new ones are
    if (book.get(timeframe)) change()
    book.load(timeframe, trades).then(
      () => {
        if (shown.current !== timeframe) change()
        else if (wanted.current === timeframe) fill(timeframe)
      },
      (err: unknown) => {
        if (!book.get(timeframe)) setFailed({ tf: timeframe, why: errorMessage(err) })
      },
    )
  }, [timeframe, tz, book, fill, reach, trades, attempt])

  // the other time frames in the background, so that every switch is at once
  useEffect(() => {
    if (ready === null) return
    const stop = new AbortController()
    void (async () => {
      for (const tf of TIMEFRAMES) {
        if (stop.signal.aborted) return
        if (!book.get(tf)) await book.load(tf, trades).catch(() => undefined)
      }
    })()
    return () => {
      stop.abort()
    }
  }, [ready, book, trades])

  // ------------------------------------------------------------ every tick
  useEffect(() => {
    let seen = useDesk.getState().ticks[id]?.last.id ?? 0
    return useDesk.subscribe((s) => {
      const mine = s.ticks[id]
      if (!mine || mine.last.id <= seen) return
      const fresh = mine.trades.filter((t) => t.id > seen)
      seen = mine.last.id
      const p = parts.current
      const tf = shown.current
      if (!p || !tf) return
      let bar: Bar | null = null
      for (const t of fresh) {
        bar = book.trade(t, tf) ?? bar
        if (!bar) continue
        p.candles.update({ time: at(bar.t), open: bar.o, high: bar.h, low: bar.l, close: bar.c })
        p.line.update({ time: at(bar.t), value: bar.c })
        p.volume.update({ time: at(bar.t), value: bar.v })
      }
      if (bar) setLast(bar)
    })
  }, [id, book])

  // ------------------------------------------------------------ the backend's candles again
  useEffect(() => {
    const refresh = () => {
      const tf = shown.current
      const tick = useDesk.getState().ticks[id]?.last
      if (!tf || document.hidden || !tick || Date.now() - tick.at > 2 * REFRESH_MS) return
      book.load(tf, trades).then(
        () => {
          if (shown.current === tf) fill(tf)
        },
        () => undefined, // the ticks go on; the next minute tries again
      )
    }
    const timer = setInterval(refresh, REFRESH_MS)
    document.addEventListener('visibilitychange', refresh)
    return () => {
      clearInterval(timer)
      document.removeEventListener('visibilitychange', refresh)
    }
  }, [id, book, fill, trades])

  const bar = hover && hover.t !== last?.t ? hover : last // the running candle: always as it is now
  const n = (x: number) => price(x, decimals)
  return (
    <section className="lv-chart" aria-label={`${inst.name} chart`}>
      <div className="tools">
        <div role="group" aria-label="Time frame" className="tfs">
          {TIMEFRAMES.map((tf) => (
            <button
              key={tf}
              type="button"
              aria-pressed={tf === timeframe}
              onClick={() => {
                set({ timeframe: tf })
              }}
            >
              {tf}
            </button>
          ))}
        </div>
        <span className="grow" />
        <div role="group" aria-label="Chart style" className="tfs">
          {(['candles', 'line'] as const).map((s) => (
            <button
              key={s}
              type="button"
              aria-pressed={s === style}
              onClick={() => {
                set({ style: s })
              }}
            >
              {s === 'candles' ? 'Candles' : 'Line'}
            </button>
          ))}
        </div>
      </div>
      <div className="stage">
        <DrawTools
          inst={inst}
          zoomOut={() => {
            draw.current?.zoomOut()
          }}
        />
        <div className="plot" aria-busy={busy}>
          <div ref={box} className="canvas" role="img" aria-label={`${inst.name}, ${timeframe} ${style}`} />
          {bar && !error && (
            <div className="ohlc m">
              {style === 'candles' && (
                <>
                  O <b>{n(bar.o)}</b> H <b>{n(bar.h)}</b> L <b>{n(bar.l)}</b>{' '}
                </>
              )}
              C <b>{n(bar.c)}</b>{' '}
              <span className={bar.c < bar.o ? 'neg' : 'pos'}>{signed(bar.c - bar.o, decimals)}</span>
            </div>
          )}
          <DrawOver inst={inst} control={() => draw.current} />
          {busy && <i className="load" />}
          {error && (
            <div className="err" role="alert">
              <p>Could not load the chart. {error}</p>
              <button
                type="button"
                className="btn2"
                onClick={() => {
                  setFailed(null)
                  setAttempt((a) => a + 1)
                }}
              >
                Load again
              </button>
            </div>
          )}
        </div>
      </div>
      {until !== null && (
        <p className="note">
          Candles up to {formats(timeframe, tz).full(until)}. Log in to FYERS in Settings to get the newer
          ones.
        </p>
      )}
    </section>
  )
}
