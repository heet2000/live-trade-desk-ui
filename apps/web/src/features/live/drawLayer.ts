import type {
  IPrimitivePaneRenderer,
  IPrimitivePaneView,
  ISeriesPrimitive,
  ISeriesPrimitiveAxisView,
  SeriesAttachedParameter,
} from 'lightweight-charts'

import { LINE_HEIGHT, type Pixel, type Shape } from './drawShapes'
import type { Colour } from './drawings'

export type Palette = Record<Colour | 'background' | 'panel', string>

export interface Scene {
  shapes: Shape[]
  /** The points of the chosen drawing: they can be dragged. */
  handles: Pixel[]
  /** Horizontal lines, with their price on the scale. */
  levels: { y: number; text: string; colour: Colour }[]
}

type Target = Parameters<IPrimitivePaneRenderer['draw']>[0]

function paint(context: CanvasRenderingContext2D, { shapes, handles }: Scene, colours: Palette) {
  context.lineJoin = 'round'
  context.lineCap = 'round'
  for (const shape of shapes) {
    context.strokeStyle = context.fillStyle = colours[shape.colour]
    context.globalAlpha = 1
    context.setLineDash([])
    context.lineWidth = 2
    context.beginPath()
    if (shape.kind === 'line') {
      context.lineWidth = shape.thin ? 1 : 2
      if (shape.dash) context.setLineDash([5, 5])
      context.moveTo(shape.start.x, shape.start.y)
      context.lineTo(shape.end.x, shape.end.y)
      if (shape.arrow) {
        const angle = Math.atan2(shape.end.y - shape.start.y, shape.end.x - shape.start.x)
        for (const turn of [-0.45, 0.45]) {
          context.moveTo(shape.end.x, shape.end.y)
          context.lineTo(shape.end.x - 11 * Math.cos(angle + turn), shape.end.y - 11 * Math.sin(angle + turn))
        }
      }
      context.stroke()
    } else if (shape.kind === 'label') {
      const row = shape.size * LINE_HEIGHT
      const top = shape.position.y - (shape.lines.length * row) / 2
      context.font = `500 ${shape.size}px Inter, system-ui, sans-serif`
      context.textBaseline = 'middle'
      context.textAlign = shape.align
      if (shape.box) {
        const width = Math.max(...shape.lines.map((line) => context.measureText(line).width)) + 10
        context.fillStyle = colours.panel
        context.globalAlpha = 0.9
        context.fillRect(
          shape.align === 'center' ? shape.position.x - width / 2 : shape.position.x - 5,
          top - 2,
          width,
          shape.lines.length * row + 4,
        )
        context.globalAlpha = 1
        context.fillStyle = colours[shape.colour]
      }
      shape.lines.forEach((line, index) => {
        context.fillText(line, shape.position.x, top + (index + 0.5) * row)
      })
    } else {
      shape.pixels.forEach((pixel, index) => {
        if (index) context.lineTo(pixel.x, pixel.y)
        else context.moveTo(pixel.x, pixel.y)
      })
      if (shape.kind === 'path') context.stroke()
      else {
        context.globalAlpha = shape.alpha
        context.fill()
      }
    }
  }
  context.globalAlpha = 1
  context.setLineDash([])
  context.lineWidth = 2
  for (const handle of handles) {
    context.beginPath()
    context.arc(handle.x, handle.y, 5, 0, 2 * Math.PI)
    context.fillStyle = colours.background
    context.strokeStyle = colours.info
    context.fill()
    context.stroke()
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

  attached(attached: SeriesAttachedParameter) {
    this.chart = attached
  }
  detached() {
    this.chart = null
  }
  updateAllViews() {
    this.scene = this.make()
    this.axis = this.scene.levels.map((level) => ({
      coordinate: () => level.y,
      text: () => level.text,
      textColor: () => this.colours?.background ?? '',
      backColor: () => this.colours?.[level.colour] ?? '',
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
