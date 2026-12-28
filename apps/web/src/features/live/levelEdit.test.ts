import { describe, expect, it } from 'vitest'

import { checkEdit, editFor, parsePrice } from './levelEdit'
import { instrument, trade } from '../../test/liveData'

describe('stop and target edit', () => {
  it('reads typed prices, commas allowed', () => {
    expect(parsePrice('9,810')).toBe(9810)
    expect(parsePrice(' ')).toBeNaN()
    expect(parsePrice('abc')).toBeNaN()
  })

  it('starts from the trade levels; no target means trailing', () => {
    const market = instrument()
    expect(editFor(market, trade())).toEqual({ tradeKey: 'gp-1', stopText: '9,750', targetText: '9,900' })
    expect(editFor(market, trade({ target: null })).targetText).toBe('')
  })

  it('checks each level against the live price', () => {
    const market = instrument({ last: 9820 })
    expect(checkEdit(market, trade(), { tradeKey: 'gp-1', stopText: '9830', targetText: '' })).toEqual({
      stop: 9830,
      target: null,
      stopOk: false,
      targetOk: true,
    })
    expect(
      checkEdit(market, trade(), { tradeKey: 'gp-1', stopText: '9800', targetText: '9810' }),
    ).toMatchObject({
      stopOk: true,
      targetOk: false,
    })
  })
})
