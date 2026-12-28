import type { LiveInstrument } from '@desk/live-stream'
import { planText, planWhy } from './tradeLines'

/** The next trades of every strategy on this instrument, in words: the chart is a picture, and a price can be
 * outside of it. The backend also says why they can not trade now, or why there is none. */
export function NextEntries({ instrument }: { instrument: LiveInstrument }) {
  const plans = instrument.plannedEntries ?? []
  const note = instrument.entriesNote
  if (!plans.length && !note) return null
  return (
    <section className="live-next" aria-label="Next entries">
      <h2>Next entries</h2>
      {plans.length > 0 && (
        <ul>
          {plans.map((plan) => (
            <li
              key={`${plan.strategyId}/${plan.strategyName}/${plan.side}`}
              data-side={plan.side}
              data-held={plan.heldBack ? true : undefined}
            >
              <b className="number">{planText(instrument, plan)}</b>
              <span>
                {plan.strategyName}, {planWhy(plan)}
              </span>
            </li>
          ))}
        </ul>
      )}
      {note && <p>{note}</p>}
    </section>
  )
}
