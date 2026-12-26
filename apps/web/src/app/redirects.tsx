import { Navigate, useParams } from 'react-router'

/** /s/:strategyId, the old frontend's strategy tab, now lives under Strategies. */
export function ToStrategy() {
  const { strategyId = '' } = useParams()
  return <Navigate to={`/strategies/${encodeURIComponent(strategyId)}/chart`} replace />
}
