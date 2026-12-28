import type { Schemas } from '@desk/api-client'

type Trade = Schemas['PnlTrade']

/** Test data of GET /api/v1/strategies/{id}/pnl and /trades. Only tests import this. */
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
function strategyPnl(trades: Trade[], strategyId = 'gold-petal-plan-b'): Schemas['StrategyPnl'] {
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
    rules: groupBy((trade) => `${trade.day.slice(0, 7)} ${trade.strategyName}`).map(
      ({ kind: group, ...result }) => ({
        month: group.slice(0, 7),
        strategyName: group.slice(8),
        ...result,
      }),
    ),
    days: groupBy((trade) => trade.day).map(({ kind: group, ...result }) => ({ day: group, ...result })),
  }
}

const PAGE = 50

/** The answers of the two addresses: the result, and its trades (given oldest first) in pages of 50. */
export function pnlRoutes(trades: Trade[], strategyId = 'gold-petal-plan-b'): Record<string, unknown> {
  const address = `GET /api/v1/strategies/${strategyId}`
  return {
    [`${address}/pnl`]: strategyPnl(trades, strategyId),
    [`${address}/trades`]: (url: string): Schemas['TradePage'] => {
      const query = new URL(url, 'http://test').searchParams
      const day = query.get('day')
      const start = Number(query.get('cursor') ?? 0)
      const list = [...trades].reverse().filter((trade) => !day || trade.day === day)
      const end = start + PAGE
      return { trades: list.slice(start, end), nextCursor: end < list.length ? String(end) : null }
    },
  }
}
