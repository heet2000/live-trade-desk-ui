import type { LiveInstrument, LiveSnapshot } from '@desk/live-stream'
import { Ico } from '@desk/ui-kit'
import { closedRows, ifStopsHit, inr, pnl, price, tone, total, trades } from './model'
import { PriceFact } from './LivePrice'
import { ClosedToday, Empty, Fact, Head } from './parts'

/** The pinned "All live" tab: every instrument with open trades, its total and one small bar per trade. */
export function AllView({
  snapshot,
  order,
  hidden,
  stale,
  timeZone,
  banner,
  chart,
  tape,
  onShow,
  onStrategies,
}: {
  snapshot: LiveSnapshot
  /** Instrument ids in tab order, then the hidden ones. */
  order: string[]
  hidden: Set<string>
  stale: boolean
  timeZone: string
  banner: React.ReactNode
  /** The live chart, for a page without a trade. */
  chart: React.ReactNode
  /** The live ticks. */
  tape: React.ReactNode
  onShow: (id: string) => void
  onStrategies: () => void
}) {
  const byId = new Map(snapshot.instruments.map((instrument) => [instrument.instrumentId, instrument]))
  const rest = snapshot.instruments
    .map((instrument) => instrument.instrumentId)
    .filter((instrumentId) => !order.includes(instrumentId))
  const list = [...order, ...rest]
    .map((instrumentId) => byId.get(instrumentId))
    .filter((instrument): instrument is LiveInstrument => !!instrument && instrument.trades.length > 0)
  const tradeCount = list.reduce((sum, instrument) => sum + instrument.trades.length, 0)
  const open = list.reduce((sum, instrument) => sum + total(instrument), 0)
  const booked = snapshot.instruments.reduce((sum, instrument) => sum + instrument.bookedToday, 0)
  const risk = list.reduce((sum, instrument) => sum + ifStopsHit(instrument), 0)
  const inProfit = list.reduce(
    (sum, instrument) => sum + instrument.trades.filter((trade) => pnl(instrument, trade) > 0).length,
    0,
  )

  // the price on top while there is one instrument; with more, each has its row
  const only = snapshot.instruments.length === 1 ? snapshot.instruments[0] : undefined

  if (!tradeCount) {
    return (
      <>
        <Head label="Open P&L, no trades" value={0} stale={stale}>
          {only && <PriceFact instrument={only} />}
          <Fact label="Booked today" value={inr(booked)} className={tone(booked)} />
        </Head>
        {banner}
        <div className="lv-body">
          <div className="lv-scr">
            {chart}
            <Empty title="No open trades" slim={chart !== null}>
              <p>
                {snapshot.strategiesRunning > 0
                  ? `${String(snapshot.strategiesRunning)} ${snapshot.strategiesRunning === 1 ? 'strategy is' : 'strategies are'} running and waiting for a signal. `
                  : 'No strategy is paper trading right now. '}
                The first trade opens its own tab here.
              </p>
              <button type="button" className="btn2" onClick={onStrategies}>
                See strategies
              </button>
            </Empty>
            {tape}
          </div>
        </div>
      </>
    )
  }

  const closed = snapshot.instruments
    .flatMap((instrument) => closedRows(instrument, true))
    .sort((first, second) => second.closed.closedAt.localeCompare(first.closed.closedAt))

  return (
    <>
      <Head label={`Open P&L, ${trades(tradeCount)}`} value={open} stale={stale}>
        {only && <PriceFact instrument={only} />}
        <Fact label="In profit" value={`${String(inProfit)} of ${String(tradeCount)}`} />
        <Fact label="Booked today" value={inr(booked)} className={tone(booked)} />
        <Fact label="If every stop hits" value={inr(risk)} className={tone(risk)} />
      </Head>
      {banner}
      <div className="lv-body">
        <div className="lv-scr">
          <div className="lv-ov th lv-th" style={{ position: 'static' }}>
            <span>Instrument</span>
            <span className="e">Live price</span>
            <i />
            <span>One bar per trade</span>
            <i />
            <span className="e">Booked today</span>
            <span className="e">Open P&amp;L</span>
          </div>
          {list.map((instrument) => {
            const profits = instrument.trades.map((trade) => pnl(instrument, trade))
            const largest = Math.max(...profits.map(Math.abs), 1)
            const openPnl = total(instrument)
            return (
              <button
                type="button"
                key={instrument.instrumentId}
                className="lv-ov r2"
                onClick={() => {
                  onShow(instrument.instrumentId)
                }}
              >
                <span>
                  <b>{instrument.name}</b>
                  <span className="mut" style={{ fontSize: 12 }}>
                    {instrument.trades.length} open {instrument.trades.length > 1 ? 'trades' : 'trade'}
                    {hidden.has(instrument.instrumentId) ? ', tab hidden' : ''}
                  </span>
                </span>
                <span className="m e h" style={{ fontSize: 14 }}>
                  {price(instrument.last, instrument.priceDecimals)}
                </span>
                <i className="h" />
                <span className="lv-bars h" style={{ ['--n' as string]: profits.length }} aria-hidden="true">
                  {profits.map((profit, index) => (
                    <div key={String(index)}>
                      <i
                        className={profit < 0 ? 'bneg' : 'bpos'}
                        style={{
                          height: `${Math.max(3, (Math.abs(profit) / largest) * 26).toFixed(1)}px`,
                          ...(profit < 0 ? { top: 32 } : { bottom: 31 }),
                        }}
                      />
                    </div>
                  ))}
                </span>
                <span className="lv-bw h">
                  {profits.length > 1 && (
                    <>
                      <span>Best</span>
                      <span className={`m ${tone(Math.max(...profits))}`}>{inr(Math.max(...profits))}</span>
                      <span>Worst</span>
                      <span className={`m ${tone(Math.min(...profits))}`}>{inr(Math.min(...profits))}</span>
                    </>
                  )}
                </span>
                <span className={`m e h ${tone(instrument.bookedToday)}`} style={{ fontSize: 14 }}>
                  {inr(instrument.bookedToday)}
                </span>
                <span className={`m e big ${stale ? 'mut' : tone(openPnl)}`}>{inr(openPnl)}</span>
                <span className="mut" style={{ justifySelf: 'end' }}>
                  <Ico name="right" size={18} />
                </span>
              </button>
            )
          })}
          {tape}
          <ClosedToday rows={closed} timeZone={timeZone} />
        </div>
      </div>
    </>
  )
}
