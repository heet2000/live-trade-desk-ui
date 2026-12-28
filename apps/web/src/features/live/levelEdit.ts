import type { LiveInstrument, LiveTrade } from '@desk/live-stream'
import { price, stopOk, targetOk } from './tradeNumbers'

/** The stop and target fields of the trade being edited, as typed. */
export interface Edit {
  tradeKey: string
  stopText: string
  targetText: string
}

/** A typed price, commas allowed; NaN when empty or not a number. */
export const parsePrice = (text: string) =>
  text.trim() ? Number.parseFloat(text.replace(/,/g, '')) : Number.NaN

export interface EditCheck {
  stop: number
  target: number | null
  stopOk: boolean
  targetOk: boolean
}

export function checkEdit(instrument: LiveInstrument, trade: LiveTrade, edit: Edit): EditCheck {
  const stop = parsePrice(edit.stopText)
  const target = edit.targetText.trim() ? parsePrice(edit.targetText) : null
  return {
    stop,
    target,
    stopOk: stopOk(instrument, trade, stop),
    targetOk: targetOk(instrument, trade, target),
  }
}

export const editFor = (instrument: LiveInstrument, trade: LiveTrade): Edit => ({
  tradeKey: trade.tradeKey,
  stopText: price(trade.stop, instrument.priceDecimals),
  targetText: trade.target !== null ? price(trade.target, instrument.priceDecimals) : '',
})
