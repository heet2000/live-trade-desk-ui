import type { Schemas } from '@desk/api-client'

type Trade = Schemas['PnlTrade']

/** Test data of GET /api/v1/strategies/{id}/pnl. Only tests import this. */
export function pnlTrade(number: number, day: string, pnl: number, over: Partial<Trade> = {}): Trade {
  return {
    tradeKey: `gp-${String(number)}`,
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

const total = (list: Trade[]) => ({
  pnl: list.reduce((sum, trade) => sum + trade.pnl, 0),
  trades: list.length,
  won: list.filter((trade) => trade.pnl > 0).length,
  lost: list.filter((trade) => trade.pnl < 0).length,
})

/** The answer as the backend builds it from these trades (given oldest first). */
export function strategyPnl(trades: Trade[], strategyId = 'gold-petal-plan-b'): Schemas['StrategyPnl'] {
  const groupBy = (key: (trade: Trade) => string) =>
    [...new Set(trades.map(key))].map((group) => ({
      kind: group,
      ...total(trades.filter((trade) => key(trade) === group)),
    }))
  return {
    strategyId,
    currency: 'INR',
    total: total(trades),
    months: groupBy((trade) => trade.day.slice(0, 7)).map(({ kind: group, ...result }) => ({
      month: group,
      ...result,
    })),
    days: groupBy((trade) => trade.day).map(({ kind: group, ...result }) => ({ day: group, ...result })),
    trades: [...trades].reverse(),
  }
}
