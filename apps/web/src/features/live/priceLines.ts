import { LineStyle, type AutoscaleInfo, type IPriceLine, type ISeriesApi } from 'lightweight-charts'

import type { TradeLine } from './tradeLines'

type Series = ISeriesApi<'Candlestick'> | ISeriesApi<'Line'>
type Colours = Record<TradeLine['tone'], string>

/** The candles keep at least this part of the height when the chart makes room for the next entries. */
const CANDLES_PART = 0.3

/** The range of the price axis with the next entries in it: the library fits only the candles, so a line above or
 * below them would be out of sight. A price that would press the candles flat stays outside. */
export function rangeWithPlans(info: AutoscaleInfo | null, prices: number[]): AutoscaleInfo | null {
  if (!info?.priceRange) return info
  const candles = info.priceRange
  const mostHeight = (candles.maxValue - candles.minValue) / CANDLES_PART
  let { minValue, maxValue } = candles
  const nearestFirst = [...prices].sort(
    (first, second) =>
      Math.max(candles.minValue - first, first - candles.maxValue) -
      Math.max(candles.minValue - second, second - candles.maxValue),
  )
  for (const price of nearestFirst) {
    const lower = Math.min(minValue, price)
    const upper = Math.max(maxValue, price)
    if (upper - lower <= mostHeight) [minValue, maxValue] = [lower, upper]
  }
  return { ...info, priceRange: { minValue, maxValue } }
}

/** Keeps the lines of one chart the same as the newest snapshot: a line moves with its price, and goes when the
 * backend does not send it any more. */
export class PriceLines {
  private readonly lines = new Map<string, { line: IPriceLine; look: string }>()
  private series: Series | null = null

  /** `series`: the one that is on the screen. The library hides the lines of a hidden series. */
  show(series: Series, wanted: TradeLine[], colours: Colours) {
    if (this.series !== series) this.clear()
    this.series = series
    const keys = new Set(wanted.map((line) => line.key))
    for (const [key, { line }] of this.lines) {
      if (keys.has(key)) continue
      series.removePriceLine(line)
      this.lines.delete(key)
    }
    for (const { key, price, title, tone, planned } of wanted) {
      const options = {
        price,
        title,
        color: colours[tone],
        lineWidth: 1 as const,
        lineStyle: planned ? LineStyle.Dashed : LineStyle.Solid,
        axisLabelVisible: true,
      }
      const look = JSON.stringify(options)
      const drawn = this.lines.get(key)
      if (drawn?.look === look) continue
      if (drawn) {
        drawn.line.applyOptions(options)
        drawn.look = look
      } else this.lines.set(key, { line: series.createPriceLine(options), look })
    }
    const planned = wanted.filter((line) => line.planned).map((line) => line.price)
    series.applyOptions({
      autoscaleInfoProvider: (candles: () => AutoscaleInfo | null) => rangeWithPlans(candles(), planned),
    })
  }

  private clear() {
    for (const { line } of this.lines.values()) this.series?.removePriceLine(line)
    this.lines.clear()
  }
}
