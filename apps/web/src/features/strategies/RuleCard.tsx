import { Link } from 'react-router'

import type { LiveInstrument } from '@desk/live-stream'
import { Chip, FactList } from '@desk/ui-kit'
import type { Strategy } from '../../shared/registry'
import { price } from '../../shared/trading'
import type { StrategyRule } from './strategyRules'

const SIDES = { buy: 'Buy above', sell: 'Sell below' } as const

/** The price of the next entry of one side of a rule, or a dash while there is none. */
function nextPrice(rule: StrategyRule, side: 'buy' | 'sell', instruments: LiveInstrument[]) {
  for (const instrument of instruments) {
    const plan = instrument.plannedEntries?.find(
      (candidate) => candidate.strategyName === rule.strategyName && candidate.side === side,
    )
    if (plan) return price(plan.price, instrument.priceDecimals)
  }
  return '–'
}

/** One rule of a strategy: its idea, where it trades next and its most important numbers. */
export function RuleCard({
  strategy,
  rule,
  number,
  instruments,
  onHold,
}: {
  strategy: Strategy
  rule: StrategyRule
  number: number
  instruments: LiveInstrument[]
  onHold: boolean
}) {
  const [onlySide] = rule.sides
  return (
    <li className="panel rule-card">
      <div className="rule-card-head">
        <div>
          <span className="muted">Rule {number}</span>
          <h3>{rule.name}</h3>
          <span className="muted">{rule.longName}</span>
        </div>
        {onHold && (
          <Chip tone="warn" icon="pause">
            On hold
          </Chip>
        )}
      </div>
      <p>{rule.idea}</p>
      <dl className="entry-prices">
        {rule.opensAt && onlySide ? (
          <div data-side={onlySide}>
            <dt>
              {rule.sides.length > 1 ? 'Opens at the' : `${onlySide === 'buy' ? 'Buy' : 'Sell'} only, at the`}
            </dt>
            <dd className="number">{rule.opensAt}</dd>
          </div>
        ) : (
          rule.sides.map((side) => (
            <div key={side} data-side={side}>
              <dt>{SIDES[side]}</dt>
              <dd className="number">{nextPrice(rule, side, instruments)}</dd>
            </div>
          ))
        )}
      </dl>
      <FactList items={rule.summary.map((fact) => ({ label: fact.label, value: fact.text }))} />
      <Link
        className="button-secondary"
        to={`/strategies/${encodeURIComponent(strategy.strategyId)}?rule=${encodeURIComponent(rule.name)}`}
      >
        Read {rule.name}
      </Link>
    </li>
  )
}
