import { AreaSeries, createChart, LineSeries, LineStyle, type IChartApi } from 'lightweight-charts'
import { useEffect, useRef } from 'react'

import type { TimeZone } from '@desk/ui-kit/format'
import { chartOptions, cssVar } from './chartTheme'

export interface DaySeries {
  days: string[] // YYYY-MM-DD
  values: number[]
}

interface Props {
  equity: DaySeries
  splitDay?: string | null
  benchmark?: DaySeries | null
  drawdown?: DaySeries | null
  tz: TimeZone
  theme: string
  height?: number
  compact?: boolean
  label: string
}

/** Equity curve (in-sample / out-of-sample in two colours), optional buy & hold and a drawdown pane. */
export function SeriesChart({
  equity,
  splitDay,
  benchmark,
  drawdown,
  tz,
  theme,
  height = 320,
  compact,
  label,
}: Props) {
  const box = useRef<HTMLDivElement>(null)
  const chart = useRef<IChartApi | null>(null)

  useEffect(() => {
    if (!box.current) return
    const c = createChart(box.current, {
      ...chartOptions(tz),
      ...(compact
        ? {
            timeScale: { visible: false, minBarSpacing: 0.01 },
            rightPriceScale: { visible: false },
            grid: { vertLines: { visible: false }, horzLines: { visible: false } },
            handleScroll: false,
            handleScale: false,
          }
        : // Twelve years of daily points must fit the width, so allow very thin bars.
          { timeScale: { timeVisible: false, borderColor: cssVar('--border'), minBarSpacing: 0.01 } }),
    })
    chart.current = c
    const pts = equity.days.map((d, i) => ({ day: d, time: d, value: equity.values[i] ?? 0 }))
    if (compact) {
      const s = c.addSeries(AreaSeries, {
        lineColor: cssVar('--accent'),
        topColor: cssVar('--accent') + '55',
        bottomColor: 'transparent',
        lineWidth: 2,
        priceLineVisible: false,
        lastValueVisible: false,
      })
      s.setData(pts)
    } else {
      const split = splitDay ?? null
      const inS = split ? pts.filter((p) => p.day <= split) : pts
      const outS = split ? pts.filter((p) => p.day >= split) : []
      c.addSeries(LineSeries, {
        color: cssVar('--accent'),
        lineWidth: 2,
        title: 'In sample',
        priceLineVisible: false,
      }).setData(inS)
      if (outS.length)
        c.addSeries(LineSeries, {
          color: cssVar('--blue'),
          lineWidth: 2,
          title: 'Out of sample',
          priceLineVisible: false,
        }).setData(outS)
      if (benchmark)
        c.addSeries(LineSeries, {
          color: cssVar('--muted'),
          lineWidth: 1,
          lineStyle: LineStyle.Dashed,
          title: 'Buy & hold',
          priceLineVisible: false,
          lastValueVisible: false,
        }).setData(benchmark.days.map((d, i) => ({ time: d, value: benchmark.values[i] ?? 0 })))
      if (drawdown) {
        const dd = c.addSeries(
          AreaSeries,
          {
            lineColor: cssVar('--neg'),
            topColor: 'transparent',
            bottomColor: cssVar('--neg') + '66',
            lineWidth: 1,
            title: 'Drawdown %',
            priceLineVisible: false,
            invertFilledArea: true,
          },
          1,
        )
        dd.setData(drawdown.days.map((d, i) => ({ time: d, value: drawdown.values[i] ?? 0 })))
        c.panes()[1]?.setHeight(Math.round(height * 0.28))
      }
    }
    c.timeScale().fitContent()
    return () => {
      c.remove()
      chart.current = null
    }
  }, [equity, splitDay, benchmark, drawdown, tz, theme, height, compact])

  return <div ref={box} style={{ height, width: '100%' }} role="img" aria-label={label} />
}
