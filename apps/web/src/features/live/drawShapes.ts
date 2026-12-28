import { isDaily, stepOf, type Bar, type Timeframe } from './candles'
import type { Colour, Mode, Point } from './drawings'
import { price, signed } from './tradeNumbers'

// Drawings as plain shapes in pixels: one description to paint them and to find the one under the mouse.

export interface Pixel {
  x: number
  y: number
}

export type Shape =
  | {
      kind: 'line'
      start: Pixel
      end: Pixel
      colour: Colour
      dash?: boolean
      thin?: boolean
      arrow?: boolean
    }
  | { kind: 'path'; pixels: Pixel[]; colour: Colour }
  | { kind: 'area'; pixels: Pixel[]; colour: Colour; alpha: number; grab?: boolean }
  | {
      kind: 'label'
      position: Pixel
      lines: string[]
      colour: Colour
      size: number
      align: 'left' | 'center'
      box?: boolean
    }

export interface View {
  width: number
  height: number
  bars: Bar[]
  timeframe: Timeframe
  decimals: number
  /** Pixels of a candle's place (0 is the first candle), and of a price. */
  x: (index: number) => number
  y: (price: number) => number | null
}

/** Average seconds between two candles, nights and weekends included: for times before the first one. */
const pace = (bars: Bar[], timeframe: Timeframe) => {
  const [first, last] = [bars[0], bars.at(-1)]
  return first && last && bars.length > 1 ? (last.time - first.time) / (bars.length - 1) : stepOf(timeframe)
}

/** The place of a moment among the candles of any time frame: the candle it belongs to, or the next one
 * when there was no trading. `exact` keeps the part of a candle (freehand). */
export function indexOf(bars: Bar[], timeframe: Timeframe, time: number, exact = false): number {
  const [first, last] = [bars[0], bars.at(-1)]
  if (!first || !last) return NaN
  if (time < first.time) return (time - first.time) / pace(bars, timeframe)
  const step = stepOf(timeframe)
  if (time >= last.time) {
    const stepsAfter = (time - last.time) / step
    return bars.length - 1 + (exact ? stepsAfter : Math.floor(stepsAfter + 1e-6))
  }
  let low = 0
  let high = bars.length - 1
  while (high - low > 1) {
    const mid = (low + high) >> 1
    if ((bars[mid]?.time ?? 0) <= time) low = mid
    else high = mid
  }
  const from = bars[low]?.time ?? 0
  const length = isDaily(timeframe) ? (bars[high]?.time ?? 0) - from : step
  const part = (time - from) / length
  return part >= 1 ? high : low + (exact ? part : 0)
}

/** The moment at a place, also before the first and after the newest candle. */
export function timeAt(bars: Bar[], timeframe: Timeframe, index: number): number {
  const [first, last] = [bars[0], bars.at(-1)]
  if (!first || !last) return NaN
  if (index < 0) return Math.round(first.time + index * pace(bars, timeframe))
  const whole = Math.min(Math.floor(index), bars.length - 1)
  const from = bars[whole]?.time ?? last.time
  const next = bars[whole + 1]?.time
  const step =
    next === undefined
      ? stepOf(timeframe)
      : Math.min(next - from, isDaily(timeframe) ? Infinity : stepOf(timeframe))
  return Math.round(from + (index - whole) * step)
}

export const FIB = [0, 0.236, 0.382, 0.5, 0.618, 0.786, 1, 1.618]

const percent = (from: number, target: number) =>
  from ? `${signed((100 * (target - from)) / from, 2)}%` : ''
const ratio = (numerator: number, denominator: number) =>
  denominator ? Math.abs(numerator / denominator).toFixed(3) : '–'

const far = (view: View, start: Pixel, end: Pixel): Pixel => {
  const [deltaX, deltaY] = [end.x - start.x, end.y - start.y]
  const length = Math.hypot(deltaX, deltaY) || 1
  const factor = (view.width + view.height + Math.abs(start.x) + Math.abs(start.y)) / length
  return { x: start.x + deltaX * factor, y: start.y + deltaY * factor }
}

const duration = (seconds: number) => {
  const minutes = Math.round(Math.abs(seconds) / 60)
  const [days, hours, min] = [Math.floor(minutes / 1440), Math.floor((minutes % 1440) / 60), minutes % 60]
  return (
    [days && `${days}d`, hours && `${hours}h`, min && !days && `${min}m`].filter(Boolean).join(' ') || '0m'
  )
}

/** The candles between two times, summed up. */
export function summary(
  bars: Bar[],
  timeframe: Timeframe,
  decimals: number,
  start: Point,
  end: Point,
): string[] {
  const [startIndex, endIndex] = [
    indexOf(bars, timeframe, start.time),
    indexOf(bars, timeframe, end.time),
  ].sort((first, second) => first - second) as [number, number]
  const inside = bars.slice(Math.max(0, Math.ceil(startIndex)), Math.max(0, Math.floor(endIndex) + 1))
  const [first, last] = [inside[0], inside.at(-1)]
  if (!first || !last) return ['No candles here']
  const shownPrice = (value: number) => price(value, decimals)
  const volume = inside.reduce((sum, bar) => sum + bar.volume, 0)
  return [
    `${inside.length} ${inside.length === 1 ? 'candle' : 'candles'}`,
    `Change ${signed(last.close - first.open, decimals)} (${percent(first.open, last.close)})`,
    `High ${shownPrice(Math.max(...inside.map((bar) => bar.high)))}`,
    `Low ${shownPrice(Math.min(...inside.map((bar) => bar.low)))}`,
    ...(volume ? [`Volume ${price(volume, 0)}`] : []),
  ]
}

export function shapesOf(
  drawing: { tool: Mode; points: Point[]; colour: Colour; text?: string },
  view: View,
): Shape[] {
  const { colour } = drawing
  const toPixel = (point: Point): Pixel => ({
    x: view.x(indexOf(view.bars, view.timeframe, point.time, drawing.tool === 'brush')),
    y: view.y(point.price) ?? NaN,
  })
  const pixels = drawing.points.map(toPixel)
  const [start, end, third] = pixels
  const [startPoint, endPoint, thirdPoint] = drawing.points
  if (!start || !startPoint || pixels.some((pixel) => Number.isNaN(pixel.x) || Number.isNaN(pixel.y)))
    return []
  const shownPrice = (value: number) => price(value, view.decimals)
  const line = (from: Pixel, target: Pixel, more = {}): Shape => ({
    kind: 'line',
    start: from,
    end: target,
    colour,
    ...more,
  })
  const rect = (from: Pixel, target: Pixel) => [
    from,
    { x: target.x, y: from.y },
    target,
    { x: from.x, y: target.y },
  ]
  const outline = (corners: Pixel[]) =>
    corners.map((corner, index) => line(corner, corners[(index + 1) % corners.length] ?? corner))

  switch (drawing.tool) {
    case 'cursor':
      return []
    case 'level':
      return [line({ x: 0, y: start.y }, { x: view.width, y: start.y })]
    case 'vertical':
      return [line({ x: start.x, y: 0 }, { x: start.x, y: view.height })]
    case 'text':
    case 'emoji': {
      const emoji = drawing.tool === 'emoji'
      const lines = [drawing.text ?? '']
      return [
        {
          kind: 'label',
          position: start,
          lines,
          colour,
          size: emoji ? 26 : 14,
          align: emoji ? 'center' : 'left',
        },
      ]
    }
    case 'brush':
      return [{ kind: 'path', pixels, colour }]
    case 'long':
    case 'short': {
      if (!end || !third || !endPoint || !thirdPoint) return []
      const corner = { x: end.x, y: start.y }
      const x = Math.min(start.x, end.x) + 6
      const [risk, gain] = [
        Math.abs(startPoint.price - endPoint.price),
        Math.abs(thirdPoint.price - startPoint.price),
      ]
      const targetAbove = third.y < start.y
      const label = (y: number, text: string): Shape => ({
        kind: 'label',
        position: { x, y },
        lines: [text],
        colour: 'text',
        size: 12,
        align: 'left',
        box: true,
      })
      return [
        { kind: 'area', pixels: rect(start, third), colour: 'pos', alpha: 0.18, grab: true },
        { kind: 'area', pixels: rect(start, end), colour: 'neg', alpha: 0.18, grab: true },
        line(start, corner, { colour: 'text' }),
        line({ x: start.x, y: third.y }, { x: end.x, y: third.y }, { colour: 'pos' }),
        line({ x: start.x, y: end.y }, end, { colour: 'neg' }),
        label(
          targetAbove ? third.y - 11 : third.y + 11,
          `Target ${shownPrice(thirdPoint.price)} (${percent(startPoint.price, thirdPoint.price)})`,
        ),
        label(
          start.y,
          `${drawing.tool === 'long' ? 'Buy' : 'Sell'} ${shownPrice(startPoint.price)}, risk 1 : ${risk ? (gain / risk).toFixed(2) : '–'}`,
        ),
        label(
          targetAbove ? end.y + 11 : end.y - 11,
          `Stop ${shownPrice(endPoint.price)} (${percent(startPoint.price, endPoint.price)})`,
        ),
      ]
    }
    case 'pattern': {
      const names = ['X', 'A', 'B', 'C', 'D']
      const out: Shape[] = [{ kind: 'path', pixels, colour }]
      const segment = (index: number) =>
        (drawing.points[index + 1]?.price ?? 0) - (drawing.points[index]?.price ?? 0)
      const dashed = (fromIndex: number, toIndex: number, text: string) => {
        const [from, target] = [pixels[fromIndex], pixels[toIndex]]
        if (!from || !target) return
        out.push(line(from, target, { dash: true, thin: true }), {
          kind: 'label',
          position: { x: (from.x + target.x) / 2, y: (from.y + target.y) / 2 },
          lines: [text],
          colour: 'text',
          size: 11,
          align: 'center',
          box: true,
        })
      }
      for (const from of [0, 2])
        if (pixels.length > from + 2)
          out.push({ kind: 'area', pixels: pixels.slice(from, from + 3), colour, alpha: 0.14, grab: true })
      dashed(0, 2, ratio(segment(1), segment(0)))
      dashed(1, 3, ratio(segment(2), segment(1)))
      dashed(2, 4, ratio(segment(3), segment(2)))
      const [first, second, last] = [drawing.points[0], drawing.points[1], drawing.points[4]]
      if (first && second && last) dashed(0, 4, ratio(last.price - second.price, second.price - first.price))
      pixels.forEach((pixel, index) => {
        const near = pixels[index ? index - 1 : 1]
        const y = near && pixel.y > near.y ? pixel.y + 14 : pixel.y - 14
        out.push({
          kind: 'label',
          position: { x: pixel.x, y },
          lines: [names[index] ?? ''],
          colour,
          size: 13,
          align: 'center',
        })
      })
      return out
    }
  }

  if (!end || !endPoint) return []
  switch (drawing.tool) {
    case 'trend':
      return [line(start, end)]
    case 'arrow':
      return [line(start, end, { arrow: true })]
    case 'ray':
      return [line(start, far(view, start, end))]
    case 'extended':
      return [line(far(view, end, start), far(view, start, end))]
    case 'box':
      return [{ kind: 'area', pixels: rect(start, end), colour, alpha: 0.12 }, ...outline(rect(start, end))]
    case 'fib': {
      const [left, right] = [Math.min(start.x, end.x), Math.max(start.x, end.x)]
      const rows = FIB.map((level) => {
        const price = endPoint.price + (startPoint.price - endPoint.price) * level
        return { fraction: level, price, y: view.y(price) ?? NaN }
      })
      return [
        ...rows.slice(1).map((row, index): Shape => {
          const alpha = index % 2 ? 0.05 : 0.11
          return {
            kind: 'area',
            pixels: rect({ x: left, y: rows[index]?.y ?? row.y }, { x: right, y: row.y }),
            colour,
            alpha,
          }
        }),
        line(start, end, { dash: true, thin: true }),
        ...rows.map((row) => line({ x: left, y: row.y }, { x: right, y: row.y })),
        ...rows.map((row): Shape => {
          const lines = [`${row.fraction} (${shownPrice(row.price)})`]
          return {
            kind: 'label',
            position: { x: left + 4, y: row.y - 8 },
            lines,
            colour: 'text',
            size: 11,
            align: 'left',
          }
        }),
      ]
    }
    case 'range': {
      const [left, right] = [Math.min(start.x, end.x), Math.max(start.x, end.x)]
      const lines = summary(view.bars, view.timeframe, view.decimals, startPoint, endPoint)
      const [top, bottom] = [
        { x: left, y: 0 },
        { x: right, y: view.height },
      ]
      return [
        { kind: 'area', pixels: rect(top, bottom), colour, alpha: 0.08 },
        line(top, { x: left, y: view.height }),
        line({ x: right, y: 0 }, bottom),
        {
          kind: 'label',
          position: { x: left + 8, y: 72 },
          lines,
          colour: 'text',
          size: 12,
          align: 'left',
          box: true,
        },
      ]
    }
    case 'measure': {
      const tone: Colour = endPoint.price < startPoint.price ? 'neg' : 'pos'
      const bars = Math.abs(
        Math.round(
          indexOf(view.bars, view.timeframe, endPoint.time) -
            indexOf(view.bars, view.timeframe, startPoint.time),
        ),
      )
      const lines = [
        `${signed(endPoint.price - startPoint.price, view.decimals)} (${percent(startPoint.price, endPoint.price)})`,
        `${bars} ${bars === 1 ? 'candle' : 'candles'}, ${duration(endPoint.time - startPoint.time)}`,
      ]
      const [mid, x] = [(start.y + end.y) / 2, (start.x + end.x) / 2]
      const y = end.y < start.y ? Math.max(24, end.y - 24) : Math.min(view.height - 24, end.y + 24)
      return [
        { kind: 'area', pixels: rect(start, end), colour: tone, alpha: 0.16 },
        line({ x: start.x, y: mid }, { x: end.x, y: mid }, { colour: tone, arrow: true }),
        line({ x, y: start.y }, { x, y: end.y }, { colour: tone, arrow: true }),
        { kind: 'label', position: { x, y }, lines, colour: 'text', size: 12, align: 'center', box: true },
      ]
    }
    case 'zoom':
      return [{ kind: 'area', pixels: rect(start, end), colour, alpha: 0.12 }, ...outline(rect(start, end))]
  }
}

export const LINE_HEIGHT = 1.35
/** About as wide as the browser paints it: only to find a label under the mouse. */
const labelWidth = (label: Extract<Shape, { kind: 'label' }>) =>
  Math.max(...label.lines.map((line) => line.length)) * label.size * (label.size > 20 ? 1 : 0.58)

const toSegment = (pixel: Pixel, start: Pixel, end: Pixel) => {
  const [deltaX, deltaY] = [end.x - start.x, end.y - start.y]
  const long = deltaX * deltaX + deltaY * deltaY
  const share = long
    ? Math.max(0, Math.min(1, ((pixel.x - start.x) * deltaX + (pixel.y - start.y) * deltaY) / long))
    : 0
  return Math.hypot(pixel.x - start.x - share * deltaX, pixel.y - start.y - share * deltaY)
}

const inside = (pixel: Pixel, pixels: Pixel[]) => {
  let odd = false
  pixels.forEach((corner, index) => {
    const nextCorner = pixels[(index + 1) % pixels.length] ?? corner
    if (
      corner.y > pixel.y !== nextCorner.y > pixel.y &&
      pixel.x < ((nextCorner.x - corner.x) * (pixel.y - corner.y)) / (nextCorner.y - corner.y) + corner.x
    )
      odd = !odd
  })
  return odd
}

/** Is `p` on one of the shapes? The inside of a big area does not count, so the chart can still be moved. */
export function touches(shapes: Shape[], pixel: Pixel, reach = 6): boolean {
  return shapes.some((shape) => {
    if (shape.kind === 'line') return toSegment(pixel, shape.start, shape.end) <= reach
    if (shape.kind === 'path')
      return shape.pixels.some(
        (current, index) =>
          index > 0 && toSegment(pixel, shape.pixels[index - 1] ?? current, current) <= reach,
      )
    if (shape.kind === 'area') return shape.grab === true && inside(pixel, shape.pixels)
    const [width, height] = [labelWidth(shape), shape.lines.length * shape.size * LINE_HEIGHT]
    const left = shape.align === 'center' ? shape.position.x - width / 2 : shape.position.x
    return (
      pixel.x >= left - 4 &&
      pixel.x <= left + width + 4 &&
      Math.abs(pixel.y - shape.position.y) <= height / 2 + 4
    )
  })
}
