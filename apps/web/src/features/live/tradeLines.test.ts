import { describe, expect, it } from 'vitest'

import { instrument, trade } from '../../test/liveData'
import { planAction, tradeLines, type PlannedEntry } from './tradeLines'

const plan = (over: Partial<PlannedEntry> = {}): PlannedEntry => ({
  strategyId: 'any-strategy',
  strategyName: 'Breakout',
  side: 'buy',
  price: 12450,
  trigger: 'touch',
  candle: null,
  note: '',
  ...over,
})

describe('the words of a next entry', () => {
  const titles = (over: Partial<PlannedEntry>, decimals = 0) => {
    const market = instrument({ trades: [], priceDecimals: decimals, plannedEntries: [plan(over)] })
    return tradeLines(market, null).map((line) => [line.title, line.shortTitle])
  }

  it('are the same for every instrument and strategy, with the decimals of the instrument', () => {
    expect(planAction(plan())).toBe('Buy above')
    expect(titles({})).toEqual([['Breakout buy above 12,450', 'Breakout 12,450']])
    expect(titles({ side: 'sell', price: 24000.5 }, 2)).toEqual([
      ['Breakout sell below 24,000.50', 'Breakout 24,000.50'],
    ])
  })
})

describe('the lines on the chart', () => {
  it('has a dashed line per next entry; its key stays the same when the price moves', () => {
    const [first] = tradeLines(instrument({ trades: [], plannedEntries: [plan()] }), null)
    const [second] = tradeLines(instrument({ trades: [], plannedEntries: [plan({ price: 12470 })] }), null)
    expect(first).toMatchObject({ price: 12450, tone: 'buy', planned: true })
    expect(second).toMatchObject({ key: first?.key, price: 12470, title: 'Breakout buy above 12,470' })
  })

  it('keeps the price on the chart while new trades are held back: the page says why over the chart', () => {
    const [line] = tradeLines(instrument({ trades: [], plannedEntries: [plan({ heldBack: true })] }), null)
    expect(line).toMatchObject({ price: 12450, planned: true })
  })

  it('has the entry, stop and target of the only trade', () => {
    const lines = tradeLines(instrument({ trades: [trade()] }), null)
    expect(lines.map((line) => [line.title, line.price, line.tone])).toEqual([
      ['HAB buy +₹60', 9800, 'buy'],
      ['HAB stop 9,750', 9750, 'stop'],
      ['HAB target 9,900', 9900, 'target'],
    ])
  })

  it('of several trades shows every entry, and the levels of the chosen one', () => {
    const trades = [trade(), trade({ tradeKey: 'gp-2', side: 'sell', strategyName: 'MRB', target: null })]
    const titles = (chosen: string | null) =>
      tradeLines(instrument({ trades }), chosen).map((line) => line.title)
    expect(titles(null)).toEqual(['HAB buy +₹60', 'MRB sell −₹60'])
    expect(titles('gp-2')).toEqual(['HAB buy +₹60', 'MRB sell −₹60', 'MRB stop 9,750'])
  })

  it('an older backend that sends no next entries still gets its trades drawn', () => {
    expect(tradeLines(instrument({ trades: [] }), null)).toEqual([])
  })
})
