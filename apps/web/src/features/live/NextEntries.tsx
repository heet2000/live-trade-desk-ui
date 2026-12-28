import type { LiveInstrument } from '@desk/live-stream'
import { planText, planWhy } from './tradeLines'

/** The next trades of every strategy on this instrument, in words: the chart is a picture, and a price can be
 * outside of it. */
export function NextEntries({ instrument }: { instrument: LiveInstrument }) {
  const plans = instrument.plannedEntries ?? []
  if (!plans.length) return null
  return (
    <section className="live-next" aria-label="Next entries">
      <h2>Next entries</h2>
      <ul>
        {plans.map((plan) => (
          <li key={`${plan.strategyId}/${plan.strategyName}/${plan.side}`} data-side={plan.side}>
            <b className="number">{planText(instrument, plan)}</b>
            <span>
              {plan.strategyName}, {planWhy(plan)}
            </span>
          </li>
        ))}
      </ul>
    </section>
  )
}
