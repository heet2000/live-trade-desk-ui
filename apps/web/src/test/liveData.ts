import type { LiveInstrument, LiveSnapshot, LiveTick, LiveTrade } from '@desk/live-stream'

/** Test data for Live Trades (shapes of the backend's GET /api/v1/live). Only tests import this. */

export function trade(over: Partial<LiveTrade> = {}): LiveTrade {
  return {
    tradeKey: 'gp-1',
    strategyId: 'gold-petal-plan-b',
    strategyName: 'HAB',
    side: 'buy',
    qty: 3,
    qtyOpened: 3,
    entry: 9800,
    stop: 9750,
    target: 9900,
    initialRisk: 50,
    openedAt: '2026-12-24T04:00:00Z',
    status: 'open',
    statusMessage: null,
    history: [{ at: '2026-12-24T04:00:00Z', kind: 'opened', price: 9800, qty: 3 }],
    can: { close: true, closePart: true, editLevels: true },
    ...over,
  }
}

export function instrument(over: Partial<LiveInstrument> = {}): LiveInstrument {
  return {
    instrumentId: 'MCX-GOLDPETAL',
    name: 'Gold Petal',
    description: 'Gold Petal Jan, MCX',
    exchange: 'MCX',
    unit: 'g',
    priceDecimals: 0,
    tickSize: 1,
    pointValue: 1,
    last: 9820,
    changeToday: 15,
    lastPriceAt: '2026-12-24T05:00:00Z',
    bookedToday: 0,
    trades: [trade()],
    closedToday: [],
    ...over,
  }
}

export function snapshot(
  instruments: LiveInstrument[] = [instrument()],
  over: Partial<LiveSnapshot> = {},
): LiveSnapshot {
  return {
    asOf: '2026-12-24T05:00:00Z',
    currency: 'INR',
    feed: { status: 'live', lastTickAt: '2026-12-24T05:00:00Z' },
    strategiesRunning: 1,
    instruments,
    ...over,
  }
}

/** A tick `id` ms after 24 Dec 2026, 05:00 UTC (when the snapshot above was made). */
export function tick(id: number, price: number, over: Partial<LiveTick> = {}): LiveTick {
  const receivedAt = Date.parse('2026-12-24T05:00:00Z') + id
  return {
    id: receivedAt,
    at: receivedAt,
    time: Math.floor(receivedAt / 1000),
    price,
    qty: 1,
    volume: 5000,
    bid: price - 1,
    ask: price + 1,
    ...over,
  }
}
