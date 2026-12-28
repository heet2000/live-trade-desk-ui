import type { LiveInstrument } from '@desk/live-stream'
import { useRisk } from '../../shared/riskLimits'
import { inr, price, tone, total, trades } from './tradeNumbers'

/** Today's change with an arrow, so the colour is never the only sign. */
function Change({ instrument, amount }: { instrument: LiveInstrument; amount: number }) {
  return (
    <span className={`number ${amount < 0 ? 'negative' : amount > 0 ? 'positive' : 'dimmed'}`}>
      {amount < 0 ? '▼ ' : amount > 0 ? '▲ ' : ''}
      {price(Math.abs(amount), instrument.priceDecimals)}
    </span>
  )
}

const FACT_KIND = { always: '', wide: ' wide-fact' }

function Fact({
  label,
  kind = 'always',
  children,
}: {
  label: string
  /** wide: only where there is room. */
  kind?: keyof typeof FACT_KIND
  children: React.ReactNode
}) {
  return (
    <div className={`summary-fact${FACT_KIND[kind]}`}>
      <dt>{label}</dt>
      <dd>{children}</dd>
    </div>
  )
}

function Total({ label, className = '', children }: { label: string; className?: string; children: string }) {
  return (
    <div className="summary-total">
      <dt>{label}</dt>
      <dd className={`number ${className}`} data-testid="summary-total">
        {children}
      </dd>
    </div>
  )
}

/** The big number on top: the open P&L, and the price, the account and today beside it. */
export function LiveSummary({
  instrument,
  counted,
  stale,
}: {
  /** The one on the chart. */
  instrument: LiveInstrument | undefined
  /** Those whose trades count. */
  counted: LiveInstrument[]
  stale: boolean
}) {
  const risk = useRisk().data
  const count = counted.reduce((sum, item) => sum + item.trades.length, 0)
  const open = counted.reduce((sum, item) => sum + total(item), 0)
  const booked = counted.reduce((sum, item) => sum + item.bookedToday, 0)
  return (
    <dl className="live-summary">
      <Total
        label={`Open P&L, ${count ? trades(count) : 'no trades'}`}
        className={stale ? 'dimmed' : tone(open)}
      >
        {inr(open)}
      </Total>
      {instrument && (
        <Fact label={instrument.description}>
          <span className="number">{price(instrument.last, instrument.priceDecimals)}</span>{' '}
          <small>
            <Change instrument={instrument} amount={instrument.changeToday} />
          </small>
        </Fact>
      )}
      <Fact label="Booked today">
        <span className={`number ${tone(booked)}`}>{inr(booked)}</span>
      </Fact>
      {risk?.account && (
        <Fact label="Account">
          <span className="number">{inr(risk.account.value, false)}</span>
        </Fact>
      )}
      <Fact label="Open trades" kind="wide">
        <span className="number">{count}</span>
      </Fact>
      {risk && (
        <Fact label="Daily loss limit" kind="wide">
          {risk.dailyLossPercent == null ? (
            <span className="warn">Off</span>
          ) : (
            <span className="number">{risk.dailyLossPercent}%</span>
          )}
        </Fact>
      )}
    </dl>
  )
}

/** An instrument that no strategy trades: its price is the big number. */
export function PriceSummary({ instrument, stale }: { instrument: LiveInstrument; stale: boolean }) {
  const open = total(instrument)
  return (
    <dl className="live-summary">
      <Total label={`${instrument.name}, ${instrument.exchange}`} className={stale ? 'dimmed' : ''}>
        {price(instrument.last, instrument.priceDecimals)}
      </Total>
      <Fact label="Today">
        <Change instrument={instrument} amount={instrument.changeToday} />
      </Fact>
      <Fact label="Open P&L">
        <span className={`number ${tone(open)}`}>{inr(open)}</span>
      </Fact>
      <Fact label="Booked today">
        <span className={`number ${tone(instrument.bookedToday)}`}>{inr(instrument.bookedToday)}</span>
      </Fact>
    </dl>
  )
}
