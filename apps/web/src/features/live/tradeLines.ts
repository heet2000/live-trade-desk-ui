import type { LiveInstrument, LiveTrade } from '@desk/live-stream'
import { inr, pnl, price } from './tradeNumbers'

/** A price that the backend sent, as a line on the chart. The page adds no level of its own. */
export interface TradeLine {
  /** Stays the same while the price of the line moves. */
  key: string
  price: number
  title: string
  /** For a phone. */
  shortTitle: string
  tone: 'buy' | 'sell' | 'stop' | 'target'
  /** Not a trade yet. */
  planned: boolean
}

export type PlannedEntry = NonNullable<LiveInstrument['plannedEntries']>[number]

export const planKey = (plan: PlannedEntry) => `${plan.strategyId}/${plan.strategyName}/${plan.side}`

/** What a strategy does next, on any instrument. */
export const planAction = (plan: PlannedEntry) => (plan.side === 'buy' ? 'Buy above' : 'Sell below')

const level = (instrument: LiveInstrument, trade: LiveTrade, name: 'stop' | 'target', value: number) => {
  const title = `${trade.strategyName} ${name} ${price(value, instrument.priceDecimals)}`
  return {
    key: `${trade.tradeKey}/${name}`,
    price: value,
    title,
    shortTitle: title,
    tone: name,
    planned: false,
  } satisfies TradeLine
}

/** The entry of every open trade, the next entries, and the stop and target of the chosen trade (or of the only
 * one: the levels of many trades at once would hide the candles). */
export function tradeLines(instrument: LiveInstrument, chosen: string | null): TradeLine[] {
  const { trades, plannedEntries = [] } = instrument
  const detailed = trades.length === 1 ? trades : trades.filter((trade) => trade.tradeKey === chosen)
  return [
    ...plannedEntries.map((plan): TradeLine => {
      const shown = price(plan.price, instrument.priceDecimals)
      return {
        key: planKey(plan),
        price: plan.price,
        title: `${plan.strategyName} ${planAction(plan).toLowerCase()} ${shown}`,
        shortTitle: `${plan.strategyName} ${shown}`,
        tone: plan.side,
        planned: true,
      }
    }),
    ...trades.map((trade): TradeLine => {
      const title = `${trade.strategyName} ${trade.side} ${inr(pnl(instrument, trade))}`
      return {
        key: trade.tradeKey,
        price: trade.entry,
        title,
        shortTitle: title,
        tone: trade.side,
        planned: false,
      }
    }),
    ...detailed.flatMap((trade) => [
      level(instrument, trade, 'stop', trade.stop),
      ...(trade.target === null ? [] : [level(instrument, trade, 'target', trade.target)]),
    ]),
  ]
}
