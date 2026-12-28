import { queryOptions } from '@tanstack/react-query'

import { api, apiBlob, type Schemas } from '@desk/api-client'
import { registryKeys } from '../../shared/registry'
import { inWords } from '../../shared/words'

export type StrategyRules = Schemas['StrategyRules']
export type StrategyRule = Schemas['StrategyRule']

const path = (id: string) => `/api/v1/strategies/${encodeURIComponent(id)}`

/** The rules of a strategy as data (contract: docs/api/backend-contract.md, section 1). A strategy without them, or an
 * older backend, answers 404: the page then offers the PDF alone. */
export const rulesQuery = (id: string) =>
  queryOptions({
    queryKey: registryKeys.rules(id),
    queryFn: () => api<StrategyRules>(`${path(id)}/rules`),
    retry: false,
    staleTime: Infinity,
  })

/** The rule book as a PDF. */
export const rulesPdfQuery = (id: string, version: number) =>
  queryOptions({
    queryKey: registryKeys.rulesPdf(id, version),
    queryFn: () => apiBlob(`${path(id)}/rules.pdf`),
    retry: false,
    staleTime: Infinity,
  })

/** "HAB", "HAB and MRB", "HAB, MRB and Trend Trade" */
export const ruleNames = (rules: StrategyRule[]) => inWords(rules.map((rule) => rule.name))

export const countOf = (count: number, word: string) => `${String(count)} ${word}${count === 1 ? '' : 's'}`
export const countStrategies = (count: number) =>
  `${String(count)} ${count === 1 ? 'strategy' : 'strategies'}`
