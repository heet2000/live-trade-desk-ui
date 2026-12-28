import { useQueries } from '@tanstack/react-query'

import { ErrorBanner, Loading } from '@desk/ui-kit'
import { PageTop } from '../../shared/PageTop'
import { useRegistry } from '../../shared/registry'
import { StrategyCard } from './StrategyCard'
import { countOf, countStrategies, rulesQuery } from './strategyRules'
import './strategies.css'

/** Every strategy the backend trades; each one opens to its rules. */
export function StrategiesPage() {
  const registry = useRegistry()
  const strategies = registry.data ?? []
  const rules = useQueries({ queries: strategies.map((strategy) => rulesQuery(strategy.strategyId)) })
  const ruleCount = rules.reduce((sum, query) => sum + (query.data?.rules.length ?? 0), 0)
  return (
    <>
      <PageTop
        title="Strategies"
        subtitle={
          registry.data &&
          `${countStrategies(strategies.length)}${ruleCount ? ` with ${countOf(ruleCount, 'rule')}` : ''}`
        }
      />
      <ErrorBanner error={registry.error} />
      {registry.isPending && <Loading />}
      {registry.data?.length === 0 && <p className="muted">There are no strategies yet.</p>}
      {strategies.map((strategy, index) => (
        <StrategyCard key={strategy.strategyId} strategy={strategy} rules={rules[index]?.data} />
      ))}
    </>
  )
}
