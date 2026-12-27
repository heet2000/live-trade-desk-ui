import type {
  IPrimitivePaneRenderer,
  IPrimitivePaneView,
  ISeriesPrimitive,
  ISeriesPrimitiveAxisView,
  SeriesAttachedParameter,
} from 'lightweight-charts'

import { LINE_HEIGHT, type Px, type Shape } from './drawShapes'
import type { Colour } from './drawings'

export type Palette = Record<Colour | 'bg' | 'panel', string>

export interface Scene {
  shapes: Shape[]
  /** The points of the chosen drawing: they can be dragged. */
  handles: Px[]
  /** Horizontal lines, with their price on the scale. */
  levels: { y: number; text: string; colour: Colour }[]
}

type Target = Parameters<IPrimitivePaneRenderer['draw']>[0]

function paint(c: CanvasRenderingContext2D, { shapes, handles }: Scene, colours: Palette) {
  c.lineJoin = 'round'
  c.lineCap = 'round'
  for (const s of shapes) {
    c.strokeStyle = c.fillStyle = colours[s.colour]
    c.globalAlpha = 1
    c.setLineDash([])
    c.lineWidth = 2
    c.beginPath()
    if (s.k === 'line') {
      c.lineWidth = s.thin ? 1 : 2
      if (s.dash) c.setLineDash([5, 5])
      c.moveTo(s.a.x, s.a.y)
      c.lineTo(s.b.x, s.b.y)
      if (s.arrow) {
        const to = Math.atan2(s.b.y - s.a.y, s.b.x - s.a.x)
        for (const turn of [-0.45, 0.45]) {
          c.moveTo(s.b.x, s.b.y)
          c.lineTo(s.b.x - 11 * Math.cos(to + turn), s.b.y - 11 * Math.sin(to + turn))
        }
      }
      c.stroke()
    } else if (s.k === 'label') {
      const row = s.size * LINE_HEIGHT
      const top = s.at.y - (s.lines.length * row) / 2
      c.font = `500 ${s.size}px Inter, system-ui, sans-serif`
      c.textBaseline = 'middle'
      c.textAlign = s.align
      if (s.box) {
        const w = Math.max(...s.lines.map((l) => c.measureText(l).width)) + 10
        c.fillStyle = colours.panel
        c.globalAlpha = 0.9
        c.fillRect(s.align === 'center' ? s.at.x - w / 2 : s.at.x - 5, top - 2, w, s.lines.length * row + 4)
        c.globalAlpha = 1
        c.fillStyle = colours[s.colour]
      }
      s.lines.forEach((l, i) => {
        c.fillText(l, s.at.x, top + (i + 0.5) * row)
      })
    } else {
      s.pts.forEach((p, i) => {
        if (i) c.lineTo(p.x, p.y)
        else c.moveTo(p.x, p.y)
      })
      if (s.k === 'path') c.stroke()
      else {
        c.globalAlpha = s.alpha
        c.fill()
      }
    }
  }
  c.globalAlpha = 1
  c.setLineDash([])
  c.lineWidth = 2
  for (const h of handles) {
    c.beginPath()
    c.arc(h.x, h.y, 5, 0, 2 * Math.PI)
    c.fillStyle = colours.bg
    c.strokeStyle = colours.info
    c.fill()
    c.stroke()
  }
}

/** Paints the drawings on top of the candles. The chart asks for the scene again whenever it moves. */
export class DrawLayer implements ISeriesPrimitive {
  colours: Palette | null = null
  private scene: Scene = { shapes: [], handles: [], levels: [] }
  private chart: SeriesAttachedParameter | null = null
  private readonly make: () => Scene
  private readonly views: IPrimitivePaneView[]
  private axis: ISeriesPrimitiveAxisView[] = []

  constructor(make: () => Scene) {
    this.make = make
    const draw = (target: Target) => {
      const colours = this.colours
      if (!colours) return
      target.useMediaCoordinateSpace(({ context }) => {
        context.save()
        paint(context, this.scene, colours)
        context.restore()
      })
    }
    this.views = [{ zOrder: () => 'top', renderer: () => ({ draw }) }]
  }

  attached(p: SeriesAttachedParameter) {
    this.chart = p
  }
  detached() {
    this.chart = null
  }
  updateAllViews() {
    this.scene = this.make()
    this.axis = this.scene.levels.map((l) => ({
      coordinate: () => l.y,
      text: () => l.text,
      textColor: () => this.colours?.bg ?? '',
      backColor: () => this.colours?.[l.colour] ?? '',
    }))
  }
  paneViews() {
    return this.views
  }
  priceAxisViews() {
    return this.axis
  }
  refresh() {
    this.chart?.requestUpdate()
  }
}
