import { useBrokerStatus } from './broker'

/** A red band on every screen whenever real-money trading is switched on (never in a paper build). */
export function LiveBand() {
  const status = useBrokerStatus()
  const s = status.data
  if (!s || (!s.liveTradingEnabled && s.liveStrategies.length === 0)) return null
  return (
    <div className="live-band" role="alert" aria-label="LIVE trading">
      <strong>LIVE</strong>
      {s.liveStrategies.length > 0
        ? ` · real money: ${s.liveStrategies.join(', ')}`
        : ' · LIVE_TRADING_ENABLED is on: strategies can be sent to a real broker after their LIVE gates'}
    </div>
  )
}
