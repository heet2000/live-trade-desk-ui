import { describe, expect, it } from 'vitest'

import { money, number, price } from './format'

describe('format', () => {
  it('formats prices, money and numbers with a real minus sign', () => {
    expect(price(2612.4)).toBe('2,612.40')
    expect(price(9800, 0)).toBe('9,800')
    expect(money(-279)).toBe('−279.00')
    expect(money(1047, true)).toBe('+1,047.00')
    expect(number(-1.25, 1, true)).toBe('−1.3')
  })

  it('shows a dash when there is no value', () => {
    expect([price(null), money(undefined), number(null)]).toEqual(['–', '–', '–'])
  })
})
