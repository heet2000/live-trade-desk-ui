import type { LiveInstrument } from '@desk/live-stream'
import { Chip, Panel } from '@desk/ui-kit'
import { useScreenSize } from '../../shared/useScreenSize'
import { price, signed } from './tradeNumbers'
import { planAction, planKey, type PlannedEntry } from './tradeLines'

const triggerShort = (plan: PlannedEntry) =>
  plan.trigger === 'touch' ? 'On touch' : `On ${plan.candle ? `${plan.candle} ` : ''}close`

const triggerLong = (plan: PlannedEntry) =>
  plan.trigger === 'touch'
    ? 'touch of the price'
    : `${plan.candle ? `${plan.candle} ` : ''}candle must close there`

function EntryCard({ instrument, plan }: { instrument: LiveInstrument; plan: PlannedEntry }) {
  const away = plan.price - instrument.last
  return (
    <li className="panel entry-card" data-side={plan.side}>
      <div>
        <b className="side-word">{planAction(plan)}</b>
        <span>
          {price(Math.abs(away), instrument.priceDecimals)} points {away < 0 ? 'down' : 'up'}
        </span>
      </div>
      <strong className="number">{price(plan.price, instrument.priceDecimals)}</strong>
      <div>
        <span>{[plan.strategyName, plan.note].filter(Boolean).join(', ')}</span>
        <span>{triggerShort(plan)}</span>
      </div>
    </li>
  )
}

function EntryRow({ instrument, plan }: { instrument: LiveInstrument; plan: PlannedEntry }) {
  return (
    <li className="entry-row" data-side={plan.side}>
      <div>
        <b className="side-word">{planAction(plan)}</b>{' '}
        <strong className="number">{price(plan.price, instrument.priceDecimals)}</strong>
        <span>
          {plan.strategyName}, {triggerLong(plan)}
        </span>
      </div>
      <div className="entry-away">
        <b className="number">{signed(plan.price - instrument.last, instrument.priceDecimals)}</b>
        <span>away</span>
      </div>
    </li>
  )
}

/** The next trades of every strategy on this instrument, highest price first: the chart is a picture, and a price can
 * be outside of it. Cards beside each other where there is room, else a list with the price now between them. */
export function NextEntries({ instrument }: { instrument: LiveInstrument }) {
  const cards = useScreenSize() === 'desktop'
  const plans = [...(instrument.plannedEntries ?? [])].sort((first, second) => second.price - first.price)
  if (!plans.length) return null
  if (cards)
    return (
      <ul className="entry-cards" aria-label="Next entries">
        {plans.map((plan) => (
          <EntryCard key={planKey(plan)} instrument={instrument} plan={plan} />
        ))}
      </ul>
    )
  const row = (plan: PlannedEntry) => <EntryRow key={planKey(plan)} instrument={instrument} plan={plan} />
  return (
    <Panel
      title="Next entries"
      className="next-entries"
      actions={
        plans.every((plan) => plan.heldBack) && (
          <Chip tone="warn" icon="pause">
            On hold
          </Chip>
        )
      }
    >
      <ul>
        {plans.filter((plan) => plan.price > instrument.last).map(row)}
        <li className="price-now">
          Price now <b className="number">{price(instrument.last, instrument.priceDecimals)}</b>
        </li>
        {plans.filter((plan) => plan.price <= instrument.last).map(row)}
      </ul>
    </Panel>
  )
}
