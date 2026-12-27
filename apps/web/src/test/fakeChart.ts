/** Stands in for lightweight-charts in unit tests: jsdom has no canvas. It keeps what the page draws.
 * The real library runs in the browser tests (e2e). */

import type { ISeriesPrimitive, SeriesAttachedParameter } from 'lightweight-charts'

interface Point {
  time: number
  [field: string]: unknown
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
      setAutoScale: () => (this.range = 'auto'),
    }
  }
  priceToCoordinate = (price: number) => 200 - price
  coordinateToPrice = (y: number) => 200 - y
  primitive: ISeriesPrimitive | null = null
  attachPrimitive(primitive: ISeriesPrimitive) {
    this.primitive = primitive
    primitive.attached?.({ requestUpdate: () => primitive.updateAllViews?.() } as SeriesAttachedParameter)
  }
}

interface Range {
  from: number
  to: number
}

export class FakeChart {
  static last: FakeChart | null = null
  series: Record<string, FakeSeries> = {}
  options: Record<string, unknown> = {}
  screenshots = 0
  removed = false
  range: Range = { from: 500, to: 600 }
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
export const CrosshairMode = { Normal: 0, Magnet: 1 }
export const TickMarkType = { Year: 0, Month: 1, DayOfMonth: 2, Time: 3, TimeWithSeconds: 4 }
