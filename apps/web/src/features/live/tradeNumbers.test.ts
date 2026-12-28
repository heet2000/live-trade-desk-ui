import { describe, expect, it } from 'vitest'

import {
  stoppedAt,
  axisStep,
  canStopToEntry,
  clampQty,
  closedRows,
  groups,
  historyText,
  ifStopsHit,
  partRange,
  inr,
  pnl,
  pnlAt,
  price,
  priceRange,
  qty,
  roundQty,
  riskMultiple,
  signed,
  sortRows,
  stopOk,
  targetOk,
  tone,
  toTick,
  total,
  tradeName,
  trades,
  when,
} from './tradeNumbers'
import { instrument, trade } from '../../test/liveData'

describe('Live Trades P&L (gross, from the API pointValue)', () => {
  it('a buy makes money when the price rises, a sell when it falls', () => {
    const market = instrument({ last: 9820, pointValue: 1 })
    expect(pnl(market, trade({ side: 'buy', entry: 9800, qty: 3 }))).toBe(60)
    expect(pnl(market, trade({ side: 'sell', entry: 9800, qty: 3 }))).toBe(-60)
  })

  it('uses pointValue for lot size and currency', () => {
    const market = instrument({ last: 2610.5, pointValue: 8450 })
    expect(pnlAt(market, trade({ entry: 2600, qty: 1 }), 2610.5)).toBe(88725)
  })

  it('adds up the tab, and what the stops would book', () => {
    const market = instrument({
      last: 9820,
      trades: [
        trade({ tradeKey: 'a', entry: 9800, stop: 9750 }),
        trade({ tradeKey: 'b', side: 'sell', entry: 9850, stop: 9900 }),
      ],
    })
    expect(total(market)).toBe(60 + 90)
    expect(ifStopsHit(market)).toBe(-150 + -150)
  })

  it('R multiple is the move from entry over the first risk', () => {
    expect(riskMultiple(instrument({ last: 9900 }), trade({ entry: 9800, initialRisk: 50 }))).toBe(2)
    expect(riskMultiple(instrument(), trade({ initialRisk: 0 }))).toBe(0)
  })
})

describe('levels', () => {
  const market = instrument({ last: 9820 })
  it('a buy stop must be below the price, a buy target above it', () => {
    const openTrade = trade({ side: 'buy' })
    expect(stopOk(market, openTrade, 9810)).toBe(true)
    expect(stopOk(market, openTrade, 9830)).toBe(false)
    expect(stopOk(market, openTrade, Number.NaN)).toBe(false)
    expect(targetOk(market, openTrade, 9900)).toBe(true)
    expect(targetOk(market, openTrade, 9800)).toBe(false)
    expect(targetOk(market, openTrade, null)).toBe(true)
  })
  it('a sell is the other way round', () => {
    const openTrade = trade({ side: 'sell' })
    expect(stopOk(market, openTrade, 9830)).toBe(true)
    expect(targetOk(market, openTrade, 9700)).toBe(true)
  })
  it('"stop to entry" only for a trade in profit whose stop is elsewhere', () => {
    expect(canStopToEntry(market, trade({ entry: 9800, stop: 9750 }))).toBe(true)
    expect(canStopToEntry(market, trade({ entry: 9800, stop: 9800 }))).toBe(false)
    expect(canStopToEntry(market, trade({ entry: 9850 }))).toBe(false)
    expect(canStopToEntry(market, trade({ can: { close: true, closePart: true, editLevels: false } }))).toBe(
      false,
    )
  })
  it('snaps to the tick', () => {
    expect(toTick(instrument({ tickSize: 0.05, priceDecimals: 2 }), 2600.07)).toBe(2600.05)
  })
  it('price range covers every level with some room, the axis step is round', () => {
    const [low, high] = priceRange(instrument())
    expect(low).toBeLessThan(9750)
    expect(high).toBeGreaterThan(9900)
    expect(axisStep(9740, 9910)).toBe(20)
    expect(axisStep(9700, 9950)).toBe(50)
    expect(axisStep(5, 5)).toBe(1)
  })
})

describe('words and numbers', () => {
  it('rupees use Indian grouping and a real minus sign', () => {
    expect(inr(123456)).toBe('+₹1,23,456')
    expect(inr(-840)).toBe('−₹840')
    expect(inr(0)).toBe('₹0')
    expect(inr(-840, false)).toBe('₹840')
  })
  it('a tone always comes with a sign', () => {
    expect(tone(5)).toBe('positive')
    expect(tone(-5)).toBe('negative')
    expect(tone(0.2)).toBe('')
  })
  it('prices, units and counts', () => {
    expect(price(2600.5, 2)).toBe('2,600.50')
    expect(signed(-3.5, 1)).toBe('−3.5')
    expect(qty({ unit: 'lot' }, 2)).toBe('2 lots')
    expect(qty({ unit: 'lot' }, 1)).toBe('1 lot')
    expect(qty({ unit: 'g' }, 3)).toBe('3 g')
    expect(trades(1)).toBe('1 trade')
    expect(trades(4)).toBe('4 trades')
    expect(tradeName(instrument(), trade())).toBe('Buy 3 g, HAB')
  })
  it('times in the chosen zone, "Today" for today', () => {
    const now = new Date('2026-12-24T10:00:00Z')
    expect(when('2026-12-24T04:12:00Z', 'Asia/Kolkata', now)).toBe('Today, 09:42')
    expect(when('2026-12-22T05:00:00Z', 'UTC', now)).toBe('22 Dec, 05:00')
  })
  it('a replayed trade from another year shows its year, so it does not look recent', () => {
    const now = new Date('2027-01-05T10:00:00Z')
    expect(when('2026-12-09T14:00:00Z', 'UTC', now)).toBe('9 Dec 2026, 14:00')
    expect(when('2027-01-02T14:00:00Z', 'UTC', now)).toBe('2 Jan, 14:00')
    // the year is the one in the chosen zone: 31 Dec 20:00 in New York is already 1 Jan in India
    const newYear = new Date('2027-01-01T02:00:00Z')
    expect(when('2027-01-01T00:30:00Z', 'Asia/Kolkata', newYear)).toBe('Today, 06:00')
    expect(when('2026-12-31T12:00:00Z', 'America/New_York', newYear)).toBe('Today, 07:00')
    expect(when('2026-12-30T12:00:00Z', 'Asia/Kolkata', newYear)).toBe('30 Dec 2026, 17:30')
  })
  it('"prices stopped at": the time alone today, with the date (and year) before today', () => {
    const now = new Date('2027-01-05T10:00:00Z')
    expect(stoppedAt('2027-01-05T09:58:07Z', 'UTC', now)).toBe('09:58:07')
    expect(stoppedAt('2027-01-04T09:58:07Z', 'UTC', now)).toBe('4 Jan, 09:58')
    expect(stoppedAt('2026-12-09T14:00:00Z', 'UTC', now)).toBe('9 Dec 2026, 14:00')
  })
  it('history lines', () => {
    const market = instrument()
    const openTrade = trade()
    expect(historyText(market, openTrade, { at: '', kind: 'opened', price: 9800, qty: 3 })).toBe(
      'Bought 3 g at 9,800',
    )
    expect(historyText(market, openTrade, { at: '', kind: 'stop_moved', price: 9790, qty: null })).toBe(
      'Stop moved to 9,790',
    )
    expect(historyText(market, openTrade, { at: '', kind: 'target_set', price: null, qty: null })).toBe(
      'Target set to trailing',
    )
    expect(historyText(market, openTrade, { at: '', kind: 'partly_closed', price: 9810, qty: 1 })).toBe(
      'Closed 1 g at 9,810',
    )
  })
})

describe('rows', () => {
  const first = trade({ tradeKey: 'a', strategyName: 'HAB', openedAt: '2026-12-24T03:00:00Z', entry: 9810 })
  const second = trade({ tradeKey: 'b', strategyName: 'MRB', openedAt: '2026-12-24T02:00:00Z', entry: 9700 })
  const third = trade({ tradeKey: 'c', strategyName: 'HAB', openedAt: '2026-12-24T04:00:00Z', entry: 9830 })
  const market = instrument({ trades: [first, second, third] })
  it('groups by strategy in order of first trade', () => {
    expect(
      groups([first, second, third]).map(([name, trades]) => [name, trades.map((trade) => trade.tradeKey)]),
    ).toEqual([
      ['HAB', ['a', 'c']],
      ['MRB', ['b']],
    ])
  })
  it('sorts oldest, best and worst first', () => {
    expect(sortRows(market, [first, second, third], 'oldest').map((trade) => trade.tradeKey)).toEqual([
      'b',
      'a',
      'c',
    ])
    expect(sortRows(market, [first, second, third], 'best').map((trade) => trade.tradeKey)).toEqual([
      'b',
      'a',
      'c',
    ])
    expect(sortRows(market, [first, second, third], 'worst').map((trade) => trade.tradeKey)).toEqual([
      'c',
      'a',
      'b',
    ])
  })
  it('closed rows name the instrument on All live only', () => {
    const item = instrument({
      closedToday: [
        { tradeKey: 'x', strategyName: 'HAB', side: 'sell', qty: 2, closedAt: '', reason: 'stop', pnl: -40 },
      ],
    })
    expect(closedRows(item, false)[0]?.what).toBe('Sell 2 g')
    expect(closedRows(item, true)[0]?.what).toBe('Gold Petal, sell 2 g')
  })
})

describe('part close quantities', () => {
  it('rounds like the backend, to 6 decimals', () => {
    expect(roundQty(3.57 - 3)).toBe(0.57)
    expect(roundQty(0.1 + 0.2)).toBe(0.3)
    expect(qty({ unit: 'oz' }, 3.57 - 3)).toBe('0.57 oz')
    expect(qty({ unit: 'lot' }, 2)).toBe('2 lots')
    expect(qty({ unit: 'lot' }, 1)).toBe('1 lot')
  })

  it('allows whole units from 1 to just below the open quantity', () => {
    expect(partRange(1.4)).toEqual({ min: 1, max: 1 })
    expect(partRange(3.57)).toEqual({ min: 1, max: 3 })
    expect(partRange(2)).toEqual({ min: 1, max: 1 })
    expect(partRange(10)).toEqual({ min: 1, max: 9 })
    expect(partRange(1)).toBeNull()
    expect(partRange(0.8)).toBeNull()
    expect(clampQty(0, { min: 1, max: 3 })).toBe(1)
    expect(clampQty(7, { min: 1, max: 3 })).toBe(3)
  })
})
