import { describe, expect, it } from 'vitest'

import { zoomPrices } from './priceZoom'

const range = { from: 100, to: 200 }
const zoom = (pixels: number, anchor = 150, from = range) => zoomPrices(from, anchor, pixels, 5, 400)
const size = ({ from, to }: { from: number; to: number }) => to - from

describe('zoomPrices', () => {
  it('up shows less, down shows more, and the price under the mouse stays in its place', () => {
    expect(size(zoom(-100))).toBeCloseTo(90.48, 2)
    expect(size(zoom(100))).toBeCloseTo(110.52, 2)
    for (const pixels of [-100, 100]) {
      const next = zoom(pixels, 120)
      expect((120 - next.from) / size(next)).toBeCloseTo(0.2)
    }
  })

  it('many small steps of a trackpad are the same as one big one', () => {
    let next = range
    for (let step = 0; step < 50; step++) next = zoom(-2, 150, next)
    expect(size(next)).toBeCloseTo(size(zoom(-100)))
  })

  it('one event has an end, and so has the range', () => {
    expect(zoom(9_000)).toEqual(zoom(300))
    let [near, far] = [range, range]
    for (let step = 0; step < 50; step++) [near, far] = [zoom(-300, 150, near), zoom(300, 150, far)]
    expect(size(near)).toBeCloseTo(5)
    expect(size(far)).toBeCloseTo(400)
  })

  it('a range that was dragged past the limits never jumps or turns around', () => {
    const wide = { from: 0, to: 1000 }
    expect(size(zoom(100, 150, wide))).toBeCloseTo(1000)
    expect(size(zoom(-100, 150, wide))).toBeCloseTo(904.8, 1)
    expect(size(zoom(-100, 150, { from: 150, to: 151 }))).toBeCloseTo(1)
    expect(zoom(100, 150, { from: 150, to: 150 })).toEqual({ from: 150, to: 150 })
  })
})
