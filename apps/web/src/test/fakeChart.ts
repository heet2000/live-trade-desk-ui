/** Stands in for lightweight-charts in unit tests: jsdom has no canvas. It keeps what the page draws.
 * The real library runs in the browser tests (e2e). */

import type { ISeriesPrimitive, SeriesAttachedParameter } from 'lightweight-charts'

interface Point {
  time: number
  [field: string]: unknown
}

class FakePriceLine {
  options: Record<string, unknown>
  constructor(options: Record<string, unknown>) {
    this.options = options
  }
  applyOptions(options: Record<string, unknown>) {
    Object.assign(this.options, options)
  }
}

export class FakeSeries {
  data: Point[] = []
  options: Record<string, unknown> = {}
  setData(points: Point[]) {
    points.forEach((point, index) => {
      const before = points[index - 1]
      if (before && before.time >= point.time) throw new Error('data must be in ascending order')
    })
    this.data = [...points]
  }
  update(point: Point) {
    const last = this.data.at(-1)
    if (last && point.time < last.time) throw new Error('Cannot update oldest data')
    if (last?.time === point.time) this.data[this.data.length - 1] = point
    else this.data.push(point)
  }
  applyOptions(options: Record<string, unknown>) {
    Object.assign(this.options, options)
  }
  /** The price scale: one pixel is one, 200 at the top. */
  range: Range | 'auto' = 'auto'
  priceScale() {
    return {
      applyOptions: () => undefined,
      setVisibleRange: (range: Range) => (this.range = range),
      getVisibleRange: () => (this.range === 'auto' ? { from: 0, to: 200 } : this.range),
      setAutoScale: () => (this.range = 'auto'),
      options: () => ({ autoScale: this.range === 'auto' }),
      width: () => 60,
    }
  }
  priceToCoordinate = (price: number) => 200 - price
  coordinateToPrice = (y: number) => 200 - y
  priceLines: FakePriceLine[] = []
  createPriceLine(options: Record<string, unknown>) {
    const line = new FakePriceLine(options)
    this.priceLines.push(line)
    return line
  }
  removePriceLine(line: FakePriceLine) {
    if (!this.priceLines.includes(line)) throw new Error('this line is not on the series')
    this.priceLines = this.priceLines.filter((other) => other !== line)
  }
  /** What the page draws itself on the series. */
  primitives: ISeriesPrimitive[] = []
  attachPrimitive(primitive: ISeriesPrimitive) {
    this.primitives.push(primitive)
    primitive.attached?.({
      series: this,
      requestUpdate: () => primitive.updateAllViews?.(),
    } as unknown as SeriesAttachedParameter)
  }
}

interface Range {
  from: number
  to: number
}

const NEWEST: Range = { from: 500, to: 600 }

export class FakeChart {
  static last: FakeChart | null = null
  series: Record<string, FakeSeries> = {}
  options: Record<string, unknown> = {}
  screenshots = 0
  removed = false
  range = NEWEST
  crosshair: (move: { time?: number }) => void = () => undefined
  scroll: (range: Range) => void = () => undefined
  constructor() {
    FakeChart.last = this
  }
  addSeries(kind: string) {
    return (this.series[kind] = new FakeSeries())
  }
  applyOptions(options: Record<string, unknown>) {
    Object.assign(this.options, options)
  }
  subscribeCrosshairMove(handler: (move: { time?: number }) => void) {
    this.crosshair = handler
  }
  timeScale() {
    return {
      subscribeVisibleLogicalRangeChange: (handler: (range: Range) => void) => (this.scroll = handler),
      getVisibleLogicalRange: () => this.range,
      setVisibleLogicalRange: (range: Range) => (this.range = range),
      resetTimeScale: () => (this.range = NEWEST),
      scrollPosition: () => 0,
      scrollToPosition: () => undefined,
      coordinateToTime: () => null,
      width: () => 800,
      logicalToCoordinate: (index: number) => index * 10,
      options: () => ({ barSpacing: 8 }),
    }
  }
  panes() {
    return [{ getHeight: () => 400 }]
  }
  takeScreenshot() {
    this.screenshots++
    const element = document.createElement('canvas')
    element.animate = () => ({}) as Animation
    return element
  }
  remove() {
    this.removed = true
  }
}

export const createChart = () => new FakeChart()
export const CandlestickSeries = 'candles'
export const LineSeries = 'line'
export const HistogramSeries = 'volume'
export const LineStyle = { Solid: 0, Dotted: 1, Dashed: 2 }
export const CrosshairMode = { Normal: 0, Magnet: 1 }
export const TickMarkType = { Year: 0, Month: 1, DayOfMonth: 2, Time: 3, TimeWithSeconds: 4 }
