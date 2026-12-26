import {
  CandlestickSeries,
  createChart,
  createSeriesMarkers,
  LineSeries,
  LineStyle,
  type IChartApi,
  type IPriceLine,
  type ISeriesApi,
  type ISeriesMarkersPluginApi,
  type SeriesMarker,
  type Time,
  type UTCTimestamp,
} from 'lightweight-charts'
import { useEffect, useRef } from 'react'

import { useLive } from '@desk/live-stream'
import type { Candle, Level, Marker, Point } from '@desk/live-stream'
import type { TimeZone } from '@desk/ui-kit/format'
import { chartOptions, cssVar } from './chartTheme'

const toBar = (c: Candle) => ({ time: c[0] as UTCTimestamp, open: c[1], high: c[2], low: c[3], close: c[4] })
const toLine = (p: Point) => ({ time: p[0] as UTCTimestamp, value: p[1] })

interface Props {
  tz: TimeZone
  theme: string
  /** Static data (other timeframes). Without it the chart follows the live 5-minute stream. */
  staticData?: { candles: Candle[]; ema9: Point[]; ema15: Point[] } | null
  height?: number
}

/**
 * Candles + EMA 9/15 + trade markers + order/stop/target lines. Created once; live updates use
 * series.update() from a store subscription, so React does not re-render on every tick.
 */
export function CandleChart({ tz, theme, staticData, height = 380 }: Props) {
  const box = useRef<HTMLDivElement>(null)
  const chart = useRef<IChartApi | null>(null)
  const candles = useRef<ISeriesApi<'Candlestick'> | null>(null)
  const e9 = useRef<ISeriesApi<'Line'> | null>(null)
  const e15 = useRef<ISeriesApi<'Line'> | null>(null)
  const markers = useRef<ISeriesMarkersPluginApi<Time> | null>(null)
  const lines = useRef<IPriceLine[]>([])

  useEffect(() => {
    if (!box.current) return
    const c = createChart(box.current, chartOptions(tz))
    candles.current = c.addSeries(CandlestickSeries, {
      upColor: cssVar('--pos'),
      downColor: cssVar('--neg'),
      wickUpColor: cssVar('--pos'),
      wickDownColor: cssVar('--neg'),
      borderVisible: false,
      priceFormat: { type: 'price', precision: 2, minMove: 0.01 },
    })
    e9.current = c.addSeries(LineSeries, {
      color: cssVar('--accent'),
      lineWidth: 2,
      priceLineVisible: false,
      lastValueVisible: false,
    })
    e15.current = c.addSeries(LineSeries, {
      color: cssVar('--blue'),
      lineWidth: 2,
      priceLineVisible: false,
      lastValueVisible: false,
    })
    markers.current = createSeriesMarkers(candles.current, [])
    chart.current = c
    return () => {
      c.remove()
      chart.current = null
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- created once; options are re-applied below
  }, [])

  useEffect(() => {
    chart.current?.applyOptions(chartOptions(tz))
    candles.current?.applyOptions({
      upColor: cssVar('--pos'),
      downColor: cssVar('--neg'),
      wickUpColor: cssVar('--pos'),
      wickDownColor: cssVar('--neg'),
    })
    e9.current?.applyOptions({ color: cssVar('--accent') })
    e15.current?.applyOptions({ color: cssVar('--blue') })
  }, [tz, theme])

  // Static data for other timeframes
  useEffect(() => {
    if (!staticData) return
    candles.current?.setData(staticData.candles.map(toBar))
    e9.current?.setData(staticData.ema9.map(toLine))
    e15.current?.setData(staticData.ema15.map(toLine))
    markers.current?.setMarkers([])
    for (const l of lines.current) candles.current?.removePriceLine(l)
    lines.current = []
    chart.current?.timeScale().fitContent()
  }, [staticData])

  // Live 5-minute data
  useEffect(() => {
    if (staticData) return
    let lastGen = -1
    let lastCandles: Candle[] | null = null
    let lastForming: Candle | null = null
    let lastMarkers: Marker[] | null = null
    let lastLevels: Level[] | null = null
    let chartLast = -Infinity // time of the newest bar on the chart (a closed candle or the forming one)
    let emaLast = -Infinity

    const render = () => {
      const snap = useLive.getState().snap
      const series = candles.current
      if (!snap || !series) return
      const ch = snap.chart
      // Lightweight Charts only updates the newest bar or appends: never send an older time.
      const put = (c: Candle) => {
        if (c[0] < chartLast) return
        series.update(toBar(c))
        chartLast = c[0]
      }
      if (snap.generated_ms !== lastGen) {
        lastGen = snap.generated_ms
        series.setData(ch.candles.map(toBar))
        e9.current?.setData(ch.ema9.map(toLine))
        e15.current?.setData(ch.ema15.map(toLine))
        chartLast = ch.candles[ch.candles.length - 1]?.[0] ?? -Infinity
        emaLast = ch.ema9[ch.ema9.length - 1]?.[0] ?? -Infinity
        lastCandles = ch.candles
        lastForming = null
        lastMarkers = null
        chart.current?.timeScale().scrollToRealTime()
      } else if (ch.candles !== lastCandles) {
        for (const c of ch.candles.slice(-3)) put(c)
        const last9 = ch.ema9[ch.ema9.length - 1]
        const last15 = ch.ema15[ch.ema15.length - 1]
        if (last9 && last15 && last9[0] >= emaLast) {
          e9.current?.update(toLine(last9))
          e15.current?.update(toLine(last15))
          emaLast = last9[0]
        }
        lastCandles = ch.candles
      }
      if (ch.forming && ch.forming !== lastForming) {
        put(ch.forming)
        lastForming = ch.forming
      }
      if (ch.markers !== lastMarkers) {
        lastMarkers = ch.markers
        const times = new Set(ch.candles.map((c) => c[0]))
        if (ch.forming) times.add(ch.forming[0])
        const ms: SeriesMarker<Time>[] = ch.markers
          .filter((m) => times.has(m.t))
          .sort((a, b) => a.t - b.t)
          .map((m) => ({
            time: m.t as UTCTimestamp,
            position: m.kind === 'entry' ? (m.side > 0 ? 'belowBar' : 'aboveBar') : 'aboveBar',
            color: m.kind === 'entry' ? (m.side > 0 ? cssVar('--pos') : cssVar('--neg')) : cssVar('--muted'),
            shape: m.kind === 'entry' ? (m.side > 0 ? 'arrowUp' : 'arrowDown') : 'circle',
            text: m.text,
          }))
        markers.current?.setMarkers(ms)
      }
      if (ch.levels !== lastLevels) {
        lastLevels = ch.levels
        for (const l of lines.current) series.removePriceLine(l)
        lines.current = ch.levels.map((l) =>
          series.createPriceLine({
            price: l.price,
            color:
              l.kind === 'stop'
                ? cssVar('--neg')
                : l.kind === 'target'
                  ? cssVar('--pos')
                  : cssVar('--accent'),
            lineWidth: 1,
            lineStyle: l.kind === 'order' ? LineStyle.Dashed : LineStyle.Dotted,
            axisLabelVisible: true,
            title: l.label,
          }),
        )
      }
    }
    render()
    return useLive.subscribe(render)
  }, [staticData])

  return (
    <div
      ref={box}
      style={{ height, width: '100%' }}
      role="img"
      aria-label="XAU/USD price chart with EMA 9 and EMA 15"
    />
  )
}
