import { describe, expect, it } from 'vitest'

import { rangeWithPlans, spreadTags } from './levelLayer'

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

describe('the names on the lines', () => {
  it('stay at their line when there is room, and never cover each other', () => {
    expect(spreadTags([20, 100, 200], 300)).toEqual([20, 100, 200])
    expect(spreadTags([20, 25, 200], 300)).toEqual([20, 44, 200])
    expect(spreadTags([20, 20, 20], 300)).toEqual([20, 44, 68])
    expect(spreadTags([], 300)).toEqual([])
  })

  it('are never cut off by the edge of the chart', () => {
    expect(spreadTags([2, 5, 150], 300)).toEqual([12, 36, 150])
    expect(spreadTags([150, 290, 299], 300)).toEqual([150, 264, 288])
  })
})
