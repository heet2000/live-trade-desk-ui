import type { LiveInstrument, LiveTrade } from '@desk/live-stream'
import { price, qty } from './tradeNumbers'

/** A price that the backend sent, as a line on the chart. The page adds no level of its own. */
export interface TradeLine {
  /** Stays the same while the price of the line moves. */
  key: string
  price: number
  title: string
  tone: 'buy' | 'sell' | 'stop' | 'target'
  /** Dashed: not a trade yet. */
  planned: boolean
}

export type PlannedEntry = NonNullable<LiveInstrument['plannedEntries']>[number]

const planKey = (plan: PlannedEntry) => `${plan.strategyId}/${plan.strategyName}/${plan.side}`

/** What a strategy does next, on any instrument: "Buy above 12,450". */
export const planText = (instrument: LiveInstrument, plan: PlannedEntry) =>
  `${plan.side === 'buy' ? 'Buy above' : 'Sell below'} ${price(plan.price, instrument.priceDecimals)}`

/** When that trade opens, and where its price comes from. */
export const planWhy = (plan: PlannedEntry) =>
  [
    plan.trigger === 'touch'
      ? 'as soon as the price is there'
      : `after a ${plan.candle ? `${plan.candle} ` : ''}candle closes there`,
    plan.note,
  ]
    .filter(Boolean)
    .join(' · ')

const levels = (trade: LiveTrade): TradeLine[] => [
  {
    key: `${trade.tradeKey}/stop`,
    price: trade.stop,
    title: `${trade.strategyName} stop`,
    tone: 'stop',
    planned: false,
  },
  ...(trade.target === null
    ? []
    : [
        {
          key: `${trade.tradeKey}/target`,
          price: trade.target,
          title: `${trade.strategyName} target`,
          tone: 'target' as const,
          planned: false,
        },
      ]),
]

/** The entry of every open trade, the next entries, and the stop and target of the chosen trade (or of the only
 * one: the levels of many trades at once would hide the candles). */
export function tradeLines(instrument: LiveInstrument, chosen: string | null): TradeLine[] {
  const { trades, plannedEntries = [] } = instrument
  const detailed = trades.length === 1 ? trades : trades.filter((trade) => trade.tradeKey === chosen)
  return [
    ...plannedEntries.map((plan): TradeLine => ({
      key: planKey(plan),
      price: plan.price,
      title: `${plan.strategyName} ${plan.side === 'buy' ? 'buy above' : 'sell below'}${plan.heldBack ? ', on hold' : ''}`,
      tone: plan.side,
      planned: true,
    })),
    ...trades.map((trade): TradeLine => ({
      key: trade.tradeKey,
      price: trade.entry,
      title: `${trade.side === 'buy' ? 'Bought' : 'Sold'} ${qty(instrument, trade.qty)}, ${trade.strategyName}`,
      tone: trade.side,
      planned: false,
    })),
    ...detailed.flatMap(levels),
  ]
}
