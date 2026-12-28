import { describe, expect, it } from 'vitest'

import { rangeWithPlans } from './priceLines'

const candles = { priceRange: { minValue: 100, maxValue: 130 } }

describe('the price axis with the next entries', () => {
  it('grows until the lines above and below the candles are in sight', () => {
    expect(rangeWithPlans(candles, [150, 90])?.priceRange).toEqual({ minValue: 90, maxValue: 150 })
  })

  it('stays as it is for a line between the candles, and without a line', () => {
    expect(rangeWithPlans(candles, [110])).toEqual(candles)
    expect(rangeWithPlans(candles, [])).toEqual(candles)
  })

  it('leaves out a line so far away that the candles would be flat, and keeps the near one', () => {
    expect(rangeWithPlans(candles, [900, 140])?.priceRange).toEqual({ minValue: 100, maxValue: 140 })
  })

  it('has nothing to do without candles', () => {
    expect(rangeWithPlans(null, [110])).toBeNull()
    expect(rangeWithPlans({ priceRange: null }, [110])).toEqual({ priceRange: null })
  })
})
