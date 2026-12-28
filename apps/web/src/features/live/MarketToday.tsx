import type { LiveInstrument, LiveTick } from '@desk/live-stream'
import { FactList, Panel } from '@desk/ui-kit'
import { price, qty } from './tradeNumbers'

const daysLeft = (days: number) =>
  days === 0 ? 'last trading day' : `${String(days)} trading ${days === 1 ? 'day' : 'days'} left`

/** What the exchange says about today. A fact that is not known is left out. */
export function MarketToday({
  instrument,
  tick,
}: {
  instrument: LiveInstrument
  tick: LiveTick | undefined
}) {
  const facts: { label: string; value: string; number: true }[] = []
  if (tick?.bid && tick.ask)
    facts.push({
      label: 'Spread',
      value: `${price(tick.ask - tick.bid, instrument.priceDecimals)} points`,
      number: true,
    })
  if (tick && tick.volume !== null)
    facts.push({ label: 'Traded', value: qty(instrument, tick.volume), number: true })
  if (instrument.contractDaysLeft != null)
    facts.push({ label: 'Contract', value: daysLeft(instrument.contractDaysLeft), number: true })
  if (!facts.length) return null
  return (
    <Panel title="Market today" className="market-today">
      <FactList items={facts} />
    </Panel>
  )
}
