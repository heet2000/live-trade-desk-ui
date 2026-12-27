import type { LiveInstrument, LiveTrade } from '@desk/live-stream'
import { price, stopOk, targetOk } from './model'

/** The stop and target fields of the trade being edited, as typed. */
export interface Edit {
  tradeKey: string
  stopText: string
  targetText: string
}

/** A typed price, commas allowed; NaN when empty or not a number. */
export const parsePrice = (s: string) => (s.trim() ? Number.parseFloat(s.replace(/,/g, '')) : Number.NaN)

export interface EditCheck {
  stop: number
  target: number | null
  stopOk: boolean
  targetOk: boolean
}

export function checkEdit(inst: LiveInstrument, t: LiveTrade, e: Edit): EditCheck {
  const stop = parsePrice(e.stopText)
  const target = e.targetText.trim() ? parsePrice(e.targetText) : null
  return { stop, target, stopOk: stopOk(inst, t, stop), targetOk: targetOk(inst, t, target) }
}

export const editFor = (inst: LiveInstrument, t: LiveTrade): Edit => ({
  tradeKey: t.tradeKey,
  stopText: price(t.stop, inst.priceDecimals),
  targetText: t.target !== null ? price(t.target, inst.priceDecimals) : '',
})
