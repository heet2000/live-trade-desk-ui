import type { Schemas } from '@desk/api-client'

type Trade = Schemas['PnlTrade']

/** Test data of GET /api/v1/strategies/{id}/pnl. Only tests import this. */
export function pnlTrade(n: number, day: string, pnl: number, over: Partial<Trade> = {}): Trade {
  return {
    tradeKey: `gp-${String(n)}`,
    day,
    instrument: 'Gold Petal',
    contract: day.slice(0, 7),
    strategyName: 'HAB',
    side: 'buy',
    qty: 3,
    unit: 'g',
    openedAt: `${day}T04:00:00Z`,
    entry: 12500,
    closedAt: `${day}T06:30:00Z`,
    exit: 12550.5,
    reason: 'trailing_stop',
    costs: 15.11,
    pnl,
    ...over,
  }
}

const total = (ts: Trade[]) => ({
  pnl: ts.reduce((a, t) => a + t.pnl, 0),
  trades: ts.length,
  won: ts.filter((t) => t.pnl > 0).length,
  lost: ts.filter((t) => t.pnl < 0).length,
})

/** The answer as the backend builds it from these trades (given oldest first). */
export function strategyPnl(trades: Trade[], strategyId = 'gold-petal-plan-b'): Schemas['StrategyPnl'] {
  const by = (key: (t: Trade) => string) =>
    [...new Set(trades.map(key))].map((k) => ({ k, ...total(trades.filter((t) => key(t) === k)) }))
  return {
    strategyId,
    currency: 'INR',
    total: total(trades),
    months: by((t) => t.day.slice(0, 7)).map(({ k, ...r }) => ({ month: k, ...r })),
    days: by((t) => t.day).map(({ k, ...r }) => ({ day: k, ...r })),
    trades: [...trades].reverse(),
  }
}
