import { Navigate, useParams } from 'react-router'

/** Old addresses of one strategy (/s/:id of the old frontend, /strategies/:id/chart and the other sub-pages
 * of this app's first version) now open the strategy's rules. */
export function ToStrategy() {
  const { strategyId = '' } = useParams()
  return <Navigate to={`/strategies/${encodeURIComponent(strategyId)}`} replace />
}
