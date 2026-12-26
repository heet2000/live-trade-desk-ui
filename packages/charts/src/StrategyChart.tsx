import {
  CandlestickSeries,
  createChart,
  createSeriesMarkers,
  LineStyle,
  type IChartApi,
  type IPriceLine,
  type ISeriesApi,
  type ISeriesMarkersPluginApi,
  type Time,
  type UTCTimestamp,
} from 'lightweight-charts'
import { useEffect, useRef } from 'react'

import { barsKey, useDesk } from '@desk/live-stream'
import type { BarsState, DeskBar, DeskLevel, DeskMarker, DeskOrder } from '@desk/live-stream'
import type { TimeZone } from '@desk/ui-kit/format'
import { chartOptions, cssVar } from './chartTheme'
import { toLines, toMarkers } from './strategyChartData'

const toBar = (c: DeskBar) => ({ time: c.t as UTCTimestamp, open: c.o, high: c.h, low: c.l, close: c.c })

interface Props {
  strategyId: string
  timeframe: string
  tz: TimeZone
  theme: string
  height?: number
  /** Compact: no time axis labels (grid view). */
  compact?: boolean
  label?: string
}

/**
 * One strategy's chart: candles in the strategy's timeframe with the forming candle, its entries and exits,
 * and a line for each open position's entry, stop and target. Reads the desk store directly and updates the
 * series in place (series.update), so React does not re-render on each bar.
 */
export function StrategyChart({
  strategyId,
  timeframe,
  tz,
  theme,
  height = 420,
  compact = false,
  label,
}: Props) {
  const box = useRef<HTMLDivElement>(null)
  const chart = useRef<IChartApi | null>(null)
  const series = useRef<ISeriesApi<'Candlestick'> | null>(null)
  const markers = useRef<ISeriesMarkersPluginApi<Time> | null>(null)
  const lines = useRef<IPriceLine[]>([])

  useEffect(() => {
    if (!box.current) return
    const c = createChart(box.current, chartOptions(tz))
    series.current = c.addSeries(CandlestickSeries, {
      upColor: cssVar('--pos'),
      downColor: cssVar('--neg'),
      wickUpColor: cssVar('--pos'),
      wickDownColor: cssVar('--neg'),
      borderVisible: false,
      priceFormat: { type: 'price', precision: 2, minMove: 0.01 },
    })
    markers.current = createSeriesMarkers(series.current, [])
    chart.current = c
    return () => {
      c.remove()
      chart.current = null
      series.current = null
      lines.current = []
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- created once; options are re-applied below
  }, [])

  useEffect(() => {
    chart.current?.applyOptions(chartOptions(tz))
    if (compact) chart.current?.applyOptions({ timeScale: { visible: false } })
    series.current?.applyOptions({
      upColor: cssVar('--pos'),
      downColor: cssVar('--neg'),
      wickUpColor: cssVar('--pos'),
      wickDownColor: cssVar('--neg'),
    })
  }, [tz, theme, compact])

  useEffect(() => {
    const key = barsKey(strategyId, timeframe)
    series.current?.setData([]) // another strategy or timeframe: never mix candles
    markers.current?.setMarkers([])
    let lastSnap = -1
    let lastRev = -1
    let lastMarks: DeskMarker[] | undefined
    let lastLevels: DeskLevel[] | undefined
    let lastOrders: DeskOrder[] | undefined
    let chartLast = -Infinity
    let times = new Set<number>()

    const put = (s: ISeriesApi<'Candlestick'>, c: DeskBar) => {
      if (c.t < chartLast) return // the chart only updates the newest candle or appends
      s.update(toBar(c))
      chartLast = c.t
      times.add(c.t)
    }

    const render = () => {
      const st = useDesk.getState()
      const s = series.current
      if (!s) return
      const b: BarsState | undefined = st.bars[key]
      let marksDirty = false
      if (b && b.snap !== lastSnap) {
        lastSnap = b.snap
        lastRev = b.rev
        const all = b.forming ? [...b.candles, b.forming] : b.candles
        s.setData(all.map(toBar))
        chartLast = all[all.length - 1]?.t ?? -Infinity
        times = new Set(all.map((c) => c.t))
        marksDirty = true
        chart.current?.timeScale().scrollToRealTime()
      } else if (b && b.rev !== lastRev) {
        lastRev = b.rev
        const before = times.size
        for (const c of b.candles.slice(-3)) put(s, c)
        if (b.forming) put(s, b.forming)
        marksDirty = times.size !== before
      }
      const marks = st.trades[strategyId]
      if (marks !== lastMarks || marksDirty) {
        lastMarks = marks
        markers.current?.setMarkers(toMarkers(marks ?? [], timeframe, times))
      }
      const levels = st.levels[strategyId]
      const orders = st.orders[strategyId]
      if (levels !== lastLevels || orders !== lastOrders) {
        lastLevels = levels
        lastOrders = orders
        for (const l of lines.current) s.removePriceLine(l)
        lines.current = toLines(levels ?? [], orders ?? []).map((l) =>
          s.createPriceLine({
            price: l.price,
            color:
              l.kind === 'stop'
                ? cssVar('--neg')
                : l.kind === 'target'
                  ? cssVar('--pos')
                  : cssVar('--accent'),
            lineWidth: 1,
            lineStyle: l.kind === 'entry' ? LineStyle.Dashed : LineStyle.Dotted,
            axisLabelVisible: true,
            title: l.title,
          }),
        )
      }
    }
    render()
    return useDesk.subscribe(render)
  }, [strategyId, timeframe])

  return (
    <div
      ref={box}
      style={{ height, width: '100%' }}
      role="img"
      aria-label={label ?? `${strategyId} chart, ${timeframe} candles with entries, exits, stop and target`}
    />
  )
}
