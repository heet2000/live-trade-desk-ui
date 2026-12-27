import { isDaily, stepOf, type Bar, type Timeframe } from './candles'
import type { Colour, Mode, Point } from './drawings'
import { price, signed } from './model'

// Drawings as plain shapes in pixels: one description to paint them and to find the one under the mouse.

export interface Px {
  x: number
  y: number
}

export type Shape =
  | { k: 'line'; a: Px; b: Px; colour: Colour; dash?: boolean; thin?: boolean; arrow?: boolean }
  | { k: 'path'; pts: Px[]; colour: Colour }
  | { k: 'area'; pts: Px[]; colour: Colour; alpha: number; grab?: boolean }
  | {
      k: 'label'
      at: Px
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
  tf: Timeframe
  decimals: number
  /** Pixels of a candle's place (0 is the first candle), and of a price. */
  x: (index: number) => number
  y: (p: number) => number | null
}

/** Average seconds between two candles, nights and weekends included: for times before the first one. */
const pace = (bars: Bar[], tf: Timeframe) => {
  const [first, last] = [bars[0], bars.at(-1)]
  return first && last && bars.length > 1 ? (last.t - first.t) / (bars.length - 1) : stepOf(tf)
}

/** The place of a moment among the candles of any time frame: the candle it belongs to, or the next one
 * when there was no trading. `exact` keeps the part of a candle (freehand). */
export function indexOf(bars: Bar[], tf: Timeframe, t: number, exact = false): number {
  const [first, last] = [bars[0], bars.at(-1)]
  if (!first || !last) return NaN
  if (t < first.t) return (t - first.t) / pace(bars, tf)
  const step = stepOf(tf)
  if (t >= last.t) {
    const n = (t - last.t) / step
    return bars.length - 1 + (exact ? n : Math.floor(n + 1e-6))
  }
  let lo = 0
  let hi = bars.length - 1
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1
    if ((bars[mid]?.t ?? 0) <= t) lo = mid
    else hi = mid
  }
  const from = bars[lo]?.t ?? 0
  const length = isDaily(tf) ? (bars[hi]?.t ?? 0) - from : step
  const part = (t - from) / length
  return part >= 1 ? hi : lo + (exact ? part : 0)
}

/** The moment at a place, also before the first and after the newest candle. */
export function timeAt(bars: Bar[], tf: Timeframe, index: number): number {
  const [first, last] = [bars[0], bars.at(-1)]
  if (!first || !last) return NaN
  if (index < 0) return Math.round(first.t + index * pace(bars, tf))
  const i = Math.min(Math.floor(index), bars.length - 1)
  const from = bars[i]?.t ?? last.t
  const next = bars[i + 1]?.t
  const step = next === undefined ? stepOf(tf) : Math.min(next - from, isDaily(tf) ? Infinity : stepOf(tf))
  return Math.round(from + (index - i) * step)
}

export const FIB = [0, 0.236, 0.382, 0.5, 0.618, 0.786, 1, 1.618]

const percent = (from: number, to: number) => (from ? `${signed((100 * (to - from)) / from, 2)}%` : '')
const ratio = (a: number, b: number) => (b ? Math.abs(a / b).toFixed(3) : '–')

const far = (v: View, a: Px, b: Px): Px => {
  const [dx, dy] = [b.x - a.x, b.y - a.y]
  const length = Math.hypot(dx, dy) || 1
  const k = (v.width + v.height + Math.abs(a.x) + Math.abs(a.y)) / length
  return { x: a.x + dx * k, y: a.y + dy * k }
}

const duration = (seconds: number) => {
  const m = Math.round(Math.abs(seconds) / 60)
  const [d, h, min] = [Math.floor(m / 1440), Math.floor((m % 1440) / 60), m % 60]
  return [d && `${d}d`, h && `${h}h`, min && !d && `${min}m`].filter(Boolean).join(' ') || '0m'
}

/** The candles between two times, summed up. */
export function summary(bars: Bar[], tf: Timeframe, decimals: number, a: Point, b: Point): string[] {
  const [i, j] = [indexOf(bars, tf, a.t), indexOf(bars, tf, b.t)].sort((x, y) => x - y) as [number, number]
  const inside = bars.slice(Math.max(0, Math.ceil(i)), Math.max(0, Math.floor(j) + 1))
  const [first, last] = [inside[0], inside.at(-1)]
  if (!first || !last) return ['No candles here']
  const n = (x: number) => price(x, decimals)
  const volume = inside.reduce((s, x) => s + x.v, 0)
  return [
    `${inside.length} ${inside.length === 1 ? 'candle' : 'candles'}`,
    `Change ${signed(last.c - first.o, decimals)} (${percent(first.o, last.c)})`,
    `High ${n(Math.max(...inside.map((x) => x.h)))}`,
    `Low ${n(Math.min(...inside.map((x) => x.l)))}`,
    ...(volume ? [`Volume ${price(volume, 0)}`] : []),
  ]
}

export function shapesOf(
  d: { tool: Mode; points: Point[]; colour: Colour; text?: string },
  v: View,
): Shape[] {
  const { colour } = d
  const at = (p: Point): Px => ({
    x: v.x(indexOf(v.bars, v.tf, p.t, d.tool === 'brush')),
    y: v.y(p.p) ?? NaN,
  })
  const pts = d.points.map(at)
  const [a, b, c] = pts
  const [pa, pb, pc] = d.points
  if (!a || !pa || pts.some((p) => Number.isNaN(p.x) || Number.isNaN(p.y))) return []
  const n = (x: number) => price(x, v.decimals)
  const line = (from: Px, to: Px, more = {}): Shape => ({ k: 'line', a: from, b: to, colour, ...more })
  const rect = (from: Px, to: Px) => [from, { x: to.x, y: from.y }, to, { x: from.x, y: to.y }]
  const outline = (r: Px[]) => r.map((p, i) => line(p, r[(i + 1) % r.length] ?? p))

  switch (d.tool) {
    case 'cursor':
      return []
    case 'level':
      return [line({ x: 0, y: a.y }, { x: v.width, y: a.y })]
    case 'vertical':
      return [line({ x: a.x, y: 0 }, { x: a.x, y: v.height })]
    case 'text':
    case 'emoji': {
      const emoji = d.tool === 'emoji'
      const lines = [d.text ?? '']
      return [{ k: 'label', at: a, lines, colour, size: emoji ? 26 : 14, align: emoji ? 'center' : 'left' }]
    }
    case 'brush':
      return [{ k: 'path', pts, colour }]
    case 'long':
    case 'short': {
      if (!b || !c || !pb || !pc) return []
      const corner = { x: b.x, y: a.y }
      const x = Math.min(a.x, b.x) + 6
      const [risk, gain] = [Math.abs(pa.p - pb.p), Math.abs(pc.p - pa.p)]
      const up = c.y < a.y
      const label = (y: number, text: string): Shape => ({
        ...{ k: 'label', at: { x, y }, lines: [text], colour: 'text', size: 12, align: 'left', box: true },
      })
      return [
        { k: 'area', pts: rect(a, c), colour: 'pos', alpha: 0.18, grab: true },
        { k: 'area', pts: rect(a, b), colour: 'neg', alpha: 0.18, grab: true },
        line(a, corner, { colour: 'text' }),
        line({ x: a.x, y: c.y }, { x: b.x, y: c.y }, { colour: 'pos' }),
        line({ x: a.x, y: b.y }, b, { colour: 'neg' }),
        label(up ? c.y - 11 : c.y + 11, `Target ${n(pc.p)} (${percent(pa.p, pc.p)})`),
        label(
          a.y,
          `${d.tool === 'long' ? 'Buy' : 'Sell'} ${n(pa.p)}, risk 1 : ${risk ? (gain / risk).toFixed(2) : '–'}`,
        ),
        label(up ? b.y + 11 : b.y - 11, `Stop ${n(pb.p)} (${percent(pa.p, pb.p)})`),
      ]
    }
    case 'pattern': {
      const names = ['X', 'A', 'B', 'C', 'D']
      const out: Shape[] = [{ k: 'path', pts, colour }]
      const leg = (i: number) => (d.points[i + 1]?.p ?? 0) - (d.points[i]?.p ?? 0)
      const dashed = (i: number, j: number, text: string) => {
        const [p, q] = [pts[i], pts[j]]
        if (!p || !q) return
        out.push(line(p, q, { dash: true, thin: true }), {
          ...{ k: 'label', at: { x: (p.x + q.x) / 2, y: (p.y + q.y) / 2 }, lines: [text] },
          ...{ colour: 'text', size: 11, align: 'center', box: true },
        })
      }
      for (const from of [0, 2])
        if (pts.length > from + 2)
          out.push({ k: 'area', pts: pts.slice(from, from + 3), colour, alpha: 0.14, grab: true })
      dashed(0, 2, ratio(leg(1), leg(0)))
      dashed(1, 3, ratio(leg(2), leg(1)))
      dashed(2, 4, ratio(leg(3), leg(2)))
      const [first, second, last] = [d.points[0], d.points[1], d.points[4]]
      if (first && second && last) dashed(0, 4, ratio(last.p - second.p, second.p - first.p))
      pts.forEach((p, i) => {
        const near = pts[i ? i - 1 : 1]
        const y = near && p.y > near.y ? p.y + 14 : p.y - 14
        out.push({
          ...{ k: 'label', at: { x: p.x, y }, lines: [names[i] ?? ''], colour, size: 13, align: 'center' },
        })
      })
      return out
    }
  }

  if (!b || !pb) return []
  switch (d.tool) {
    case 'trend':
      return [line(a, b)]
    case 'arrow':
      return [line(a, b, { arrow: true })]
    case 'ray':
      return [line(a, far(v, a, b))]
    case 'extended':
      return [line(far(v, b, a), far(v, a, b))]
    case 'box':
      return [{ k: 'area', pts: rect(a, b), colour, alpha: 0.12 }, ...outline(rect(a, b))]
    case 'fib': {
      const [x1, x2] = [Math.min(a.x, b.x), Math.max(a.x, b.x)]
      const rows = FIB.map((f) => {
        const p = pb.p + (pa.p - pb.p) * f
        return { f, p, y: v.y(p) ?? NaN }
      })
      return [
        ...rows.slice(1).map((r, i): Shape => {
          const alpha = i % 2 ? 0.05 : 0.11
          return { k: 'area', pts: rect({ x: x1, y: rows[i]?.y ?? r.y }, { x: x2, y: r.y }), colour, alpha }
        }),
        line(a, b, { dash: true, thin: true }),
        ...rows.map((r) => line({ x: x1, y: r.y }, { x: x2, y: r.y })),
        ...rows.map((r): Shape => {
          const lines = [`${r.f} (${n(r.p)})`]
          return { k: 'label', at: { x: x1 + 4, y: r.y - 8 }, lines, colour: 'text', size: 11, align: 'left' }
        }),
      ]
    }
    case 'range': {
      const [x1, x2] = [Math.min(a.x, b.x), Math.max(a.x, b.x)]
      const lines = summary(v.bars, v.tf, v.decimals, pa, pb)
      const [top, end] = [
        { x: x1, y: 0 },
        { x: x2, y: v.height },
      ]
      return [
        { k: 'area', pts: rect(top, end), colour, alpha: 0.08 },
        line(top, { x: x1, y: v.height }),
        line({ x: x2, y: 0 }, end),
        { k: 'label', at: { x: x1 + 8, y: 72 }, lines, colour: 'text', size: 12, align: 'left', box: true },
      ]
    }
    case 'measure': {
      const tone: Colour = pb.p < pa.p ? 'neg' : 'pos'
      const bars = Math.abs(Math.round(indexOf(v.bars, v.tf, pb.t) - indexOf(v.bars, v.tf, pa.t)))
      const lines = [
        `${signed(pb.p - pa.p, v.decimals)} (${percent(pa.p, pb.p)})`,
        `${bars} ${bars === 1 ? 'candle' : 'candles'}, ${duration(pb.t - pa.t)}`,
      ]
      const [mid, x] = [(a.y + b.y) / 2, (a.x + b.x) / 2]
      const y = b.y < a.y ? Math.max(24, b.y - 24) : Math.min(v.height - 24, b.y + 24)
      return [
        { k: 'area', pts: rect(a, b), colour: tone, alpha: 0.16 },
        line({ x: a.x, y: mid }, { x: b.x, y: mid }, { colour: tone, arrow: true }),
        line({ x, y: a.y }, { x, y: b.y }, { colour: tone, arrow: true }),
        { k: 'label', at: { x, y }, lines, colour: 'text', size: 12, align: 'center', box: true },
      ]
    }
    case 'zoom':
      return [{ k: 'area', pts: rect(a, b), colour, alpha: 0.12 }, ...outline(rect(a, b))]
  }
}

export const LINE_HEIGHT = 1.35
/** About as wide as the browser paints it: only to find a label under the mouse. */
const labelWidth = (s: Extract<Shape, { k: 'label' }>) =>
  Math.max(...s.lines.map((l) => l.length)) * s.size * (s.size > 20 ? 1 : 0.58)

const toSegment = (p: Px, a: Px, b: Px) => {
  const [dx, dy] = [b.x - a.x, b.y - a.y]
  const long = dx * dx + dy * dy
  const k = long ? Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / long)) : 0
  return Math.hypot(p.x - a.x - k * dx, p.y - a.y - k * dy)
}

const inside = (p: Px, pts: Px[]) => {
  let odd = false
  pts.forEach((a, i) => {
    const b = pts[(i + 1) % pts.length] ?? a
    if (a.y > p.y !== b.y > p.y && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) odd = !odd
  })
  return odd
}

/** Is `p` on one of the shapes? The inside of a big area does not count, so the chart can still be moved. */
export function touches(shapes: Shape[], p: Px, reach = 6): boolean {
  return shapes.some((s) => {
    if (s.k === 'line') return toSegment(p, s.a, s.b) <= reach
    if (s.k === 'path') return s.pts.some((b, i) => i > 0 && toSegment(p, s.pts[i - 1] ?? b, b) <= reach)
    if (s.k === 'area') return s.grab === true && inside(p, s.pts)
    const [w, h] = [labelWidth(s), s.lines.length * s.size * LINE_HEIGHT]
    const left = s.align === 'center' ? s.at.x - w / 2 : s.at.x
    return p.x >= left - 4 && p.x <= left + w + 4 && Math.abs(p.y - s.at.y) <= h / 2 + 4
  })
}
