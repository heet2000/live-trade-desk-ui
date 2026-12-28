import { Button, Segmented } from '@desk/ui-kit'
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
import { useDisplaySettings } from '../../lib/displaySettings'
import { price, signed } from './tradeNumbers'
import { wheelOnPrices } from './priceZoom'
import { fetchCandles } from './chartApi'
import { CandleBook, isDaily, TIMEFRAMES, type Bar, type Timeframe } from './candles'
import { useChartView, type ChartStyle } from './chartView'
import { DrawControl } from './drawControl'
import { DrawOver, DrawTools } from './DrawTools'
import { NextEntries } from './NextEntries'
import { PriceLines } from './priceLines'
import { tradeLines } from './tradeLines'

/** Load older candles when fewer than this are left of the screen. */
const NEAR_THE_START = 80
/** Empty candles between the newest one and the price scale. */
const RIGHT_GAP = 6
/** While ticks come, the backend's own candles replace ours this often. */
const REFRESH_MS = 60_000
const FADE_MS = 280
/** Room for 10,000: a wider label would push the candles sideways while the prices zoom. */
const PRICES_WIDTH = 64
/** The wheel on the price axis shows at least this many price steps, and at most this many times the highest price. */
const LEAST_STEPS = 5
const MOST_HEIGHTS = 2
/** At most this many pages back to reach the start of an old drawing. */
const PAGES_BACK = 10

interface Parts {
  chart: IChartApi
  candles: ISeriesApi<'Candlestick'>
  line: ISeriesApi<'Line'>
  volume: ISeriesApi<'Histogram'>
  priceLines: PriceLines
}

const toChartTime = (time: number) => time as UTCTimestamp

/** The theme's colours as the canvas can read them (it does not know var() or light-dark()). */
function colours(element: HTMLElement) {
  const probe = document.createElement('i')
  element.append(probe)
  const read = (name: string) => {
    probe.style.color = `var(--${name})`
    return getComputedStyle(probe).color
  }
  const palette = {
    background: read('bg'),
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
  return palette
}

function formats(timeframe: Timeframe, chosenZone: string) {
  const timeZone = isDaily(timeframe) ? 'UTC' : chosenZone // a daily candle is a date, the same everywhere
  const formatter = (options: Intl.DateTimeFormatOptions) => {
    const dateFormat = new Intl.DateTimeFormat('en-GB', { timeZone, hourCycle: 'h23', ...options })
    return (seconds: number) => dateFormat.format(seconds * 1000)
  }
  const year = formatter({ year: 'numeric' })
  const month = formatter({ month: 'short' })
  const day = formatter({ day: 'numeric', month: 'short' })
  const time = formatter({ hour: '2-digit', minute: '2-digit' })
  const full = formatter({
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    ...(isDaily(timeframe) ? {} : { hour: '2-digit', minute: '2-digit' }),
  })
  return {
    full,
    mark: (seconds: number, type: TickMarkType) =>
      type === TickMarkType.Time || type === TickMarkType.TimeWithSeconds
        ? time(seconds)
        : !isDaily(timeframe) || type === TickMarkType.DayOfMonth
          ? day(seconds) // the library's months begin in UTC: in New York it can still be the 30th
          : type === TickMarkType.Month
            ? month(seconds)
            : year(seconds),
  }
}

const calm = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches

/** The chart as it was, on top of the new one, fading out: one time frame flows into the next. */
function fadeFrom(chart: IChartApi, box: HTMLElement) {
  box.querySelectorAll('.live-fade').forEach((oldPicture) => {
    oldPicture.remove()
  })
  if (calm()) return
  const old = chart.takeScreenshot()
  old.className = 'live-fade'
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
export default function PriceChart({
  instrument,
  timeZone,
  chosen = null,
  stale = false,
}: {
  instrument: LiveInstrument
  timeZone: string
  /** The trade that is open in the side panel: its stop and target are drawn too. */
  chosen?: string | null
  /** The snapshot is old: what comes next is not known. */
  stale?: boolean
}) {
  const { instrumentId: id, name, priceDecimals: decimals } = instrument
  const theme = useDisplaySettings((state) => state.theme)
  const { timeframe, style, set } = useChartView()
  const box = useRef<HTMLDivElement>(null)
  const parts = useRef<Parts | null>(null)
  const draw = useRef<DrawControl | null>(null)
  const [book] = useState(() => new CandleBook((timeframe, before) => fetchCandles(id, timeframe, before)))
  /** What is drawn now: the chosen time frame once its candles are here. */
  const shown = useRef<Timeframe | null>(null)
  const wanted = useRef(timeframe)
  const [ready, setReady] = useState<Timeframe | null>(null)
  const [failed, setFailed] = useState<{ timeframe: Timeframe; why: string } | null>(null)
  const [until, setUntil] = useState<number | null>(null)
  const [last, setLast] = useState<Bar | null>(null)
  const [hover, setHover] = useState<Bar | null>(null)
  const [attempt, setAttempt] = useState(0)
  const error = failed?.timeframe === timeframe && ready !== timeframe ? failed.why : null
  const busy = ready !== timeframe && error === null

  /** All candles of `timeframe` into the chart. */
  const fill = useCallback(
    (timeframe: Timeframe) => {
      const chartParts = parts.current
      const series = book.get(timeframe)
      if (!chartParts || !series) return
      chartParts.candles.setData(
        series.bars.map((bar) => ({
          time: toChartTime(bar.time),
          open: bar.open,
          high: bar.high,
          low: bar.low,
          close: bar.close,
        })),
      )
      chartParts.line.setData(series.bars.map((bar) => ({ time: toChartTime(bar.time), value: bar.close })))
      chartParts.volume.setData(
        series.bars.map((bar) => ({ time: toChartTime(bar.time), value: bar.volume })),
      )
      setLast(series.bars.at(-1) ?? null)
      setUntil(series.until)
    },
    [book],
  )

  const trades = useCallback(() => useDesk.getState().ticks[id]?.trades ?? [], [id])

  /** One page of older candles in front, at the same place. */
  const back = useCallback(
    async (timeframe: Timeframe) => {
      const added = await book.older(timeframe)
      const scale = parts.current?.chart.timeScale()
      const now = scale?.getVisibleLogicalRange()
      if (!added || shown.current !== timeframe || !scale || !now) return 0
      fill(timeframe)
      scale.setVisibleLogicalRange({ from: now.from + added, to: now.to + added })
      return added
    },
    [book, fill],
  )

  /** The candles back to the start of the drawings that reach into the chart. */
  const reach = useCallback(
    async (timeframe: Timeframe) => {
      for (let index = 0; index < PAGES_BACK; index++) {
        const first = book.get(timeframe)?.bars[0]?.time
        if (first === undefined || shown.current !== timeframe || draw.current?.oldest(first) == null) return
        if (!(await back(timeframe).catch(() => 0))) return
      }
    },
    [book, back],
  )

  // ------------------------------------------------------------ the chart itself, once
  useEffect(() => {
    const element = box.current
    if (!element) return
    const chart = createChart(element, {
      autoSize: true,
      rightPriceScale: { borderVisible: false, minimumWidth: PRICES_WIDTH },
      timeScale: { borderVisible: false, rightOffset: RIGHT_GAP, barSpacing: 8, minBarSpacing: 1 },
    })
    const chartParts: Parts = {
      chart,
      volume: chart.addSeries(HistogramSeries, {
        priceScaleId: '',
        priceFormat: { type: 'volume' },
        lastValueVisible: false,
        priceLineVisible: false,
      }),
      candles: chart.addSeries(CandlestickSeries),
      line: chart.addSeries(LineSeries, { lineWidth: 2 }),
      priceLines: new PriceLines(),
    }
    chartParts.volume.priceScale().applyOptions({ scaleMargins: { top: 0.84, bottom: 0 } })
    parts.current = chartParts

    chart.subscribeCrosshairMove((move) => {
      const bars = shown.current ? book.get(shown.current)?.bars : undefined
      setHover(bars?.find((bar) => bar.time === move.time) ?? null)
    })
    const onRange = (range: LogicalRange | null) => {
      const timeframe = shown.current
      if (!timeframe || !range || range.from > NEAR_THE_START) return
      back(timeframe).catch(() => undefined) // the next move of the chart tries again
    }
    chart.timeScale().subscribeVisibleLogicalRangeChange(onRange)
    const control = new DrawControl(
      element,
      chart,
      chartParts.candles,
      id,

      () => {
        const timeframe = shown.current
        const bars = timeframe && book.get(timeframe)?.bars
        return timeframe && bars ? { timeframe, bars, line: useChartView.getState().style === 'line' } : null
      },
    )
    draw.current = control
    // A double click on the prices fits them again. The library does this too, but only for two clicks within half
    // a second; the browser's own event follows the speed that is set on the computer.
    const fitPrices = (event: MouseEvent) => {
      if (event.clientX - element.getBoundingClientRect().left > chart.timeScale().width())
        chartParts.candles.priceScale().setAutoScale(true)
    }
    element.addEventListener('dblclick', fitPrices)
    const stopWheel = wheelOnPrices(element, chart, chartParts.candles, () => {
      const bars = shown.current ? (book.get(shown.current)?.bars ?? []) : []
      return {
        least: LEAST_STEPS * 10 ** -control.decimals,
        most: MOST_HEIGHTS * bars.reduce((highest, bar) => Math.max(highest, bar.high), 0),
      }
    })
    return () => {
      stopWheel()
      element.removeEventListener('dblclick', fitPrices)
      control.stop()
      draw.current = null
      parts.current = null
      shown.current = null
      chart.remove()
    }
  }, [book, back, id])

  // ------------------------------------------------------------ colours, decimals
  useEffect(() => {
    const chartParts = parts.current
    if (!chartParts || !box.current) return
    const palette = colours(box.current)
    chartParts.chart.applyOptions({
      layout: {
        background: { color: palette.background },
        textColor: palette.text,
        fontFamily: 'Inter, system-ui, sans-serif',
      },
      grid: { vertLines: { color: palette.grid }, horzLines: { color: palette.grid } },
      // the price line follows the mouse; the library's own default pulls it to the candle's close
      crosshair: {
        mode: CrosshairMode.Normal,
        vertLine: { color: palette.cross },
        horzLine: { color: palette.cross },
      },
    })
    const priceFormat = {
      type: 'price' as const,
      precision: decimals,
      minMove: 10 ** -decimals,
    }
    chartParts.candles.applyOptions({
      upColor: palette.pos,
      downColor: palette.neg,
      borderUpColor: palette.pos,
      borderDownColor: palette.neg,
      wickUpColor: palette.pos,
      wickDownColor: palette.neg,
      priceFormat,
    })
    chartParts.line.applyOptions({ color: palette.info, priceFormat })
    chartParts.volume.applyOptions({ color: palette.volume })
    if (draw.current) {
      draw.current.name = name
      draw.current.decimals = decimals
      draw.current.layer.colours = { ...palette, text: palette.ink }
      draw.current.layer.refresh()
    }
  }, [theme, name, decimals])

  // ------------------------------------------------------------ candles or line
  const drawn = useRef<ChartStyle | null>(null)
  useEffect(() => {
    const chartParts = parts.current
    if (!chartParts) return
    if (drawn.current && drawn.current !== style && box.current) fadeFrom(chartParts.chart, box.current)
    drawn.current = style
    chartParts.candles.applyOptions({ visible: style === 'candles' })
    chartParts.line.applyOptions({ visible: style === 'line' })
  }, [style])

  // ------------------------------------------------------------ open trades and next entries, as the backend sends them
  const now = stale ? { ...instrument, plannedEntries: [], entriesNote: null } : instrument
  const lines = JSON.stringify(tradeLines(now, chosen)) // a snapshot without news draws nothing
  useEffect(() => {
    const chartParts = parts.current
    if (!chartParts || !box.current) return
    const palette = colours(box.current)
    chartParts.priceLines.show(
      style === 'line' ? chartParts.line : chartParts.candles,
      JSON.parse(lines) as ReturnType<typeof tradeLines>,
      { buy: palette.info, sell: palette.text, stop: palette.neg, target: palette.pos },
    )
  }, [lines, style, theme])

  // ------------------------------------------------------------ the time frame
  useEffect(() => {
    wanted.current = timeframe
    const change = () => {
      const chartParts = parts.current
      const element = box.current
      if (!chartParts || !element || wanted.current !== timeframe) return
      const scale = chartParts.chart.timeScale()
      const same = shown.current === timeframe // only the time zone is new: the view stays as it is
      // keep the place: at the newest candle, or around the same moment
      const middle =
        shown.current && scale.scrollPosition() < -1 ? scale.coordinateToTime(scale.width() / 2) : null
      if (shown.current) fadeFrom(chartParts.chart, element)
      if (!same) {
        draw.current?.zoomOut()
        chartParts.candles.priceScale().setAutoScale(true) // the old prices can cut the new candles off
      }
      shown.current = timeframe
      const format = formats(timeframe, timeZone)
      chartParts.chart.applyOptions({
        localization: { timeFormatter: (time: UTCTimestamp) => format.full(time) },
        timeScale: { timeVisible: !isDaily(timeframe), tickMarkFormatter: format.mark },
      })
      fill(timeframe)
      const bars = book.get(timeframe)?.bars ?? []
      const index = middle === null ? -1 : bars.findIndex((bar) => bar.time >= Number(middle))
      if (!same)
        scale.scrollToPosition(
          index > 0 ? index - bars.length + scale.width() / scale.options().barSpacing / 2 : RIGHT_GAP,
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
      (error: unknown) => {
        if (!book.get(timeframe)) setFailed({ timeframe, why: errorMessage(error) })
      },
    )
  }, [timeframe, timeZone, book, fill, reach, trades, attempt])

  // the other time frames in the background, so that every switch is at once
  useEffect(() => {
    if (ready === null) return
    const stop = new AbortController()
    void (async () => {
      for (const timeframe of TIMEFRAMES) {
        if (stop.signal.aborted) return
        if (!book.get(timeframe)) await book.load(timeframe, trades).catch(() => undefined)
      }
    })()
    return () => {
      stop.abort()
    }
  }, [ready, book, trades])

  // ------------------------------------------------------------ every tick
  useEffect(() => {
    let seen = useDesk.getState().ticks[id]?.last.id ?? 0
    return useDesk.subscribe((state) => {
      const mine = state.ticks[id]
      if (!mine || mine.last.id <= seen) return
      const fresh = mine.trades.filter((tick) => tick.id > seen)
      seen = mine.last.id
      const chartParts = parts.current
      const timeframe = shown.current
      if (!chartParts || !timeframe) return
      let bar: Bar | null = null
      for (const tick of fresh) {
        bar = book.trade(tick, timeframe) ?? bar
        if (!bar) continue
        chartParts.candles.update({
          time: toChartTime(bar.time),
          open: bar.open,
          high: bar.high,
          low: bar.low,
          close: bar.close,
        })
        chartParts.line.update({ time: toChartTime(bar.time), value: bar.close })
        chartParts.volume.update({ time: toChartTime(bar.time), value: bar.volume })
      }
      if (bar) setLast(bar)
    })
  }, [id, book])

  // ------------------------------------------------------------ the backend's candles again
  useEffect(() => {
    const refresh = () => {
      const timeframe = shown.current
      const tick = useDesk.getState().ticks[id]?.last
      if (!timeframe || document.hidden || !tick || Date.now() - tick.at > 2 * REFRESH_MS) return
      book.load(timeframe, trades).then(
        () => {
          if (shown.current === timeframe) fill(timeframe)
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

  /** The newest candles at their first width, and the prices fit by themselves. */
  const resetView = () => {
    draw.current?.forgetZoom()
    parts.current?.candles.priceScale().setAutoScale(true)
    parts.current?.chart.timeScale().resetTimeScale()
  }

  const bar = hover && hover.time !== last?.time ? hover : last // the running candle: always as it is now
  const shownPrice = (value: number) => price(value, decimals)
  return (
    <section className="live-chart" aria-label={`${instrument.name} chart`}>
      <div className="tools">
        <Segmented
          slim
          label="Time frame"
          value={timeframe}
          options={TIMEFRAMES.map((option) => ({ value: option, label: option }))}
          onChange={(option) => {
            set({ timeframe: option })
          }}
        />
        <span className="grow" />
        <Button
          kind="quiet"
          title="Back to the newest candles. A double click on the prices resets only the prices."
          onClick={resetView}
        >
          Reset view
        </Button>
        <Segmented
          slim
          label="Chart style"
          value={style}
          options={[
            { value: 'candles' as const, label: 'Candles' },
            { value: 'line' as const, label: 'Line' },
          ]}
          onChange={(chartStyle) => {
            set({ style: chartStyle })
          }}
        />
      </div>
      <NextEntries instrument={now} />
      <div className="stage">
        <DrawTools
          instrument={instrument}
          zoomOut={() => {
            draw.current?.zoomOut()
          }}
        />
        <div className="plot" aria-busy={busy}>
          <div
            ref={box}
            className="canvas"
            role="img"
            aria-label={`${instrument.name}, ${timeframe} ${style}`}
          />
          {bar && !error && (
            <div className="ohlc number">
              {style === 'candles' && (
                <>
                  O <b>{shownPrice(bar.open)}</b> H <b>{shownPrice(bar.high)}</b> L{' '}
                  <b>{shownPrice(bar.low)}</b>{' '}
                </>
              )}
              C <b>{shownPrice(bar.close)}</b>{' '}
              <span className={bar.close < bar.open ? 'negative' : 'positive'}>
                {signed(bar.close - bar.open, decimals)}
              </span>
            </div>
          )}
          <DrawOver instrument={instrument} control={() => draw.current} />
          {busy && <i className="loading-line" />}
          {error && (
            <div className="chart-error" role="alert">
              <p>Could not load the chart. {error}</p>
              <Button
                onClick={() => {
                  setFailed(null)
                  setAttempt((previous) => previous + 1)
                }}
              >
                Load again
              </Button>
            </div>
          )}
        </div>
      </div>
      {until !== null && (
        <p className="note">
          Candles up to {formats(timeframe, timeZone).full(until)}. Log in to your broker in Settings to get
          newer ones.
        </p>
      )}
    </section>
  )
}
