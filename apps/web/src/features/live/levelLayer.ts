import type {
  AutoscaleInfo,
  IPrimitivePaneRenderer,
  IPrimitivePaneView,
  ISeriesPrimitive,
  SeriesAttachedParameter,
} from 'lightweight-charts'

import type { TradeLine } from './tradeLines'

export type LevelColours = Record<TradeLine['tone'] | 'panel', string>
type Target = Parameters<IPrimitivePaneRenderer['draw']>[0]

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

const TAG_HEIGHT = 22
const TAG_GAP = 2
/** From the tag to the price scale. */
const TAG_EDGE = 8
const TAG_FONT = "600 12px 'JetBrains Mono', ui-monospace, Menlo, monospace"

/** The middle of every tag, from top to bottom: at its line, but never over another tag or cut off by the edge of a
 * chart of this height. */
export function spreadTags(middles: number[], height: number): number[] {
  const step = TAG_HEIGHT + TAG_GAP
  const edge = step / 2
  const spread: number[] = []
  for (const middle of middles) spread.push(Math.max(middle, (spread.at(-1) ?? edge - step) + step))
  let lowest = height - edge
  for (let index = spread.length - 1; index >= 0; index--) {
    spread[index] = Math.min(spread[index] ?? lowest, lowest)
    lowest = (spread[index] ?? lowest) - step
  }
  return spread
}

/** Prices of trades and next entries: a dashed line over the whole chart, with its name in a frame at the right. The
 * library's own price lines have no frame and put their name over the scale. */
export class LevelLayer implements ISeriesPrimitive {
  /** What is on the screen now. */
  lines: TradeLine[] = []
  private colours: LevelColours | null = null
  private short = false
  private places: { line: TradeLine; y: number }[] = []
  private chart: SeriesAttachedParameter | null = null
  private readonly views: IPrimitivePaneView[]

  constructor() {
    const draw = (target: Target) => {
      const colours = this.colours
      if (!colours) return
      target.useMediaCoordinateSpace(({ context, mediaSize }) => {
        context.save()
        this.paint(context, mediaSize, colours)
        context.restore()
      })
    }
    this.views = [{ zOrder: () => 'top', renderer: () => ({ draw }) }]
  }

  /** `short`: the names for a phone. */
  show(lines: TradeLine[], colours: LevelColours, short: boolean) {
    this.lines = lines
    this.colours = colours
    this.short = short
    this.chart?.requestUpdate()
  }

  attached(attached: SeriesAttachedParameter) {
    this.chart = attached
  }
  detached() {
    this.chart = null
  }
  updateAllViews() {
    this.places = this.lines
      .flatMap((line) => {
        const y = this.chart?.series.priceToCoordinate(line.price)
        return y == null ? [] : [{ line, y: Number(y) }]
      })
      .sort((first, second) => first.y - second.y)
  }
  paneViews() {
    return this.views
  }

  private paint(
    context: CanvasRenderingContext2D,
    { width, height }: { width: number; height: number },
    colours: LevelColours,
  ) {
    context.font = TAG_FONT
    context.textBaseline = 'middle'
    context.lineWidth = 1
    const inSight = this.places.filter(({ y }) => y >= 0 && y <= height)
    const middles = spreadTags(
      inSight.map(({ y }) => y),
      height,
    )
    inSight.forEach(({ line, y }, index) => {
      const middle = middles[index] ?? y
      const text = this.short ? line.shortTitle : line.title
      const tagWidth = context.measureText(text).width + 16
      const left = width - tagWidth - TAG_EDGE
      context.strokeStyle = colours[line.tone]
      context.setLineDash([5, 4])
      context.beginPath()
      context.moveTo(0, Math.round(y) + 0.5)
      context.lineTo(width, Math.round(y) + 0.5)
      context.stroke()
      context.setLineDash([])
      context.beginPath()
      context.roundRect(left, middle - TAG_HEIGHT / 2, tagWidth, TAG_HEIGHT, 5)
      context.fillStyle = colours.panel
      context.fill()
      context.stroke()
      context.fillStyle = colours[line.tone]
      context.fillText(text, left + 8, middle + 1)
    })
  }
}
