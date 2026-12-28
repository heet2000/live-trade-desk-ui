import { Meter, Panel } from '@desk/ui-kit'
import { monthName } from '../../shared/days'
import type { StrategyPnl } from '../../shared/strategyPnl'
import { inr, tone } from '../../shared/trading'

/** What each rule made in one month, the best first. The bars share the whole: a longer one did more, up or down. */
export function PnlByRule({ results, month }: { results: NonNullable<StrategyPnl['rules']>; month: string }) {
  const rules = results
    .filter((result) => result.month === month)
    .sort((first, second) => second.pnl - first.pnl)
  const whole = rules.reduce((sum, rule) => sum + Math.abs(rule.pnl), 0)
  return (
    <Panel
      title="P&L by rule"
      className="pnl-by-rule"
      actions={<span className="muted">{monthName(month).split(' ')[0]}</span>}
    >
      {rules.length ? (
        <ul>
          {rules.map((rule) => (
            <li key={rule.strategyName}>
              <span>{rule.strategyName}</span>
              <span className={`number ${tone(rule.pnl)}`}>{inr(rule.pnl)}</span>
              <Meter
                share={whole ? Math.abs(rule.pnl) / whole : 0}
                tone={rule.pnl < 0 ? 'negative' : 'positive'}
              />
            </li>
          ))}
        </ul>
      ) : (
        <p className="muted">No trade closed in this month.</p>
      )}
    </Panel>
  )
}
