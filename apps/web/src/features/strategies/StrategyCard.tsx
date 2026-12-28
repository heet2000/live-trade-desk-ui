import { useId, useState } from 'react'
import { Link } from 'react-router'

import { useDesk } from '@desk/live-stream'
import { Button, Icon, Notice } from '@desk/ui-kit'
import { StartAgainButton } from '../../shared/KillSwitch'
import type { Strategy } from '../../shared/registry'
import { useStrategyPnl } from '../../shared/strategyPnl'
import { inr, tone } from '../../shared/trading'
import { liveStrategy } from './liveStrategy'
import { RuleCard } from './RuleCard'
import { StateChip } from './StateChip'
import { ruleNames, type StrategyRules } from './strategyRules'

/** One row of cards with lines from the strategy to each of them; more rules than this go on several rows. */
const MOST_BESIDE_EACH_OTHER = 4
const WORDS = ['', '', 'Both', 'All three', 'All four', 'All five']

const FACT_CLASS = { always: '', wide: 'wide-fact', small: 'small-screen-fact' }
interface Fact {
  label: string
  value: string | number
  number?: boolean
  tone?: string
  shown?: keyof typeof FACT_CLASS
}

function onHoldText(count: number, reason: string) {
  if (count < 2) return `It is on hold because ${reason}.`
  return `${WORDS[count] ?? `All ${String(count)}`} rules are on hold because ${reason}.`
}

/** One strategy with its numbers. It opens to a card for each of its rules. */
export function StrategyCard({ strategy, rules }: { strategy: Strategy; rules: StrategyRules | undefined }) {
  const live = liveStrategy(
    useDesk((state) => state.live),
    strategy,
  )
  const total = useStrategyPnl(strategy.strategyId).data?.total
  const [open, setOpen] = useState(false)
  const rulesId = useId()
  const paused = strategy.state === 'PAUSED'
  const instruments = live?.instruments ?? []
  const facts: Fact[] = [
    {
      label: 'Trades',
      value: instruments.length
        ? instruments.map((instrument) => `${instrument.name}, ${instrument.exchange}`).join('; ')
        : strategy.instruments.join(', '),
      shown: 'wide',
    },
    { label: 'Rules inside', value: rules?.rules.length ?? '–', number: true },
    { label: 'Open trades', value: live?.openTrades ?? '–', number: true },
    { label: 'Closed trades', value: total?.trades ?? '–', number: true, shown: 'small' },
    {
      label: 'Total P&L',
      value: total ? inr(total.pnl) : '–',
      number: true,
      ...(total ? { tone: tone(total.pnl) } : {}),
    },
  ]
  return (
    <section className="strategy" aria-label={strategy.name}>
      <div className="panel strategy-card">
        <span className="icon-tile strategy-mark">
          <Icon name="layers" size={22} />
        </span>
        <div className="strategy-name">
          <h2>{strategy.name}</h2>
          {rules && <span className="muted">{ruleNames(rules.rules)}</span>}
        </div>
        <dl className="strategy-facts">
          {facts.map((fact) => (
            <div key={fact.label} className={FACT_CLASS[fact.shown ?? 'always']}>
              <dt>{fact.label}</dt>
              <dd className={`${fact.number ? 'number ' : ''}${fact.tone ?? ''}`}>{fact.value}</dd>
            </div>
          ))}
        </dl>
        <StateChip state={strategy.state} />
        {rules ? (
          <Button
            kind="primary"
            aria-expanded={open}
            aria-controls={rulesId}
            onClick={() => {
              setOpen(!open)
            }}
          >
            {open ? 'Hide rules' : 'Read all rules'}{' '}
            <Icon name={open ? 'chevronUp' : 'chevronDown'} />
          </Button>
        ) : (
          <Link className="button" to={`/strategies/${encodeURIComponent(strategy.strategyId)}`}>
            Read its rules
          </Link>
        )}
      </div>
      {open && rules && (
        <ul
          id={rulesId}
          className="rule-cards"
          aria-label={`Rules of ${strategy.name}`}
          data-one-row={rules.rules.length <= MOST_BESIDE_EACH_OTHER || undefined}
        >
          {rules.rules.map((rule, index) => (
            <RuleCard
              key={rule.name}
              strategy={strategy}
              rule={rule}
              number={index + 1}
              instruments={instruments}
              onHold={paused || live?.heldBack != null}
            />
          ))}
        </ul>
      )}
      {paused ? (
        <Notice tone="warn" icon="pause" action={<StartAgainButton />}>
          <strong>It is stopped.</strong> Nothing new opens until you start it again.
        </Notice>
      ) : (
        live?.heldBack && (
          <Notice tone="warn" icon="pause">
            {onHoldText(rules?.rules.length ?? 1, live.heldBack)}
          </Notice>
        )
      )}
    </section>
  )
}
