import type { LiveInstrument, LiveSnapshot } from '@desk/live-stream'
import { Ico } from '@desk/ui-kit'
import { closedRows, ifStopsHit, inr, pnl, price, tone, total, trades } from './model'
import { PriceFact } from './LivePrice'
import { ClosedToday, Empty, Fact, Head } from './parts'

/** The pinned "All live" tab: every instrument with open trades, its total and one small bar per trade. */
export function AllView({
  snap,
  order,
  hidden,
  stale,
  tz,
  banner,
  chart,
  tape,
  onShow,
  onStrategies,
}: {
  snap: LiveSnapshot
  /** Instrument ids in tab order, then the hidden ones. */
  order: string[]
  hidden: Set<string>
  stale: boolean
  tz: string
  banner: React.ReactNode
  /** The live chart, for a page without a trade. */
  chart: React.ReactNode
  /** The live ticks. */
  tape: React.ReactNode
  onShow: (id: string) => void
  onStrategies: () => void
}) {
  const byId = new Map(snap.instruments.map((i) => [i.instrumentId, i]))
  const rest = snap.instruments.map((i) => i.instrumentId).filter((k) => !order.includes(k))
  const list = [...order, ...rest]
    .map((k) => byId.get(k))
    .filter((i): i is LiveInstrument => !!i && i.trades.length > 0)
  const n = list.reduce((a, i) => a + i.trades.length, 0)
  const open = list.reduce((a, i) => a + total(i), 0)
  const booked = snap.instruments.reduce((a, i) => a + i.bookedToday, 0)
  const risk = list.reduce((a, i) => a + ifStopsHit(i), 0)
  const inProfit = list.reduce((a, i) => a + i.trades.filter((t) => pnl(i, t) > 0).length, 0)

  // the price on top while there is one instrument; with more, each has its row
  const only = snap.instruments.length === 1 ? snap.instruments[0] : undefined

  if (!n) {
    return (
      <>
        <Head label="Open P&L, no trades" value={0} stale={stale}>
          {only && <PriceFact inst={only} />}
          <Fact label="Booked today" value={inr(booked)} cls={tone(booked)} />
        </Head>
        {banner}
        <div className="lv-body">
          <div className="lv-scr">
            {chart}
            <Empty title="No open trades" slim={chart !== null}>
              <p>
                {snap.strategiesRunning > 0
                  ? `${String(snap.strategiesRunning)} ${snap.strategiesRunning === 1 ? 'strategy is' : 'strategies are'} running and waiting for a signal. `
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

  const closed = snap.instruments
    .flatMap((i) => closedRows(i, true))
    .sort((a, b) => b.closed.closedAt.localeCompare(a.closed.closedAt))

  return (
    <>
      <Head label={`Open P&L, ${trades(n)}`} value={open} stale={stale}>
        {only && <PriceFact inst={only} />}
        <Fact label="In profit" value={`${String(inProfit)} of ${String(n)}`} />
        <Fact label="Booked today" value={inr(booked)} cls={tone(booked)} />
        <Fact label="If every stop hits" value={inr(risk)} cls={tone(risk)} />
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
          {list.map((i) => {
            const ps = i.trades.map((t) => pnl(i, t))
            const mx = Math.max(...ps.map(Math.abs), 1)
            const v = total(i)
            return (
              <button
                type="button"
                key={i.instrumentId}
                className="lv-ov r2"
                onClick={() => {
                  onShow(i.instrumentId)
                }}
              >
                <span>
                  <b>{i.name}</b>
                  <span className="mut" style={{ fontSize: 12 }}>
                    {i.trades.length} open {i.trades.length > 1 ? 'trades' : 'trade'}
                    {hidden.has(i.instrumentId) ? ', tab hidden' : ''}
                  </span>
                </span>
                <span className="m e h" style={{ fontSize: 14 }}>
                  {price(i.last, i.priceDecimals)}
                </span>
                <i className="h" />
                <span className="lv-bars h" style={{ ['--n' as string]: ps.length }} aria-hidden="true">
                  {ps.map((p, k) => (
                    <div key={String(k)}>
                      <i
                        className={p < 0 ? 'bneg' : 'bpos'}
                        style={{
                          height: `${Math.max(3, (Math.abs(p) / mx) * 26).toFixed(1)}px`,
                          ...(p < 0 ? { top: 32 } : { bottom: 31 }),
                        }}
                      />
                    </div>
                  ))}
                </span>
                <span className="lv-bw h">
                  {ps.length > 1 && (
                    <>
                      <span>Best</span>
                      <span className={`m ${tone(Math.max(...ps))}`}>{inr(Math.max(...ps))}</span>
                      <span>Worst</span>
                      <span className={`m ${tone(Math.min(...ps))}`}>{inr(Math.min(...ps))}</span>
                    </>
                  )}
                </span>
                <span className={`m e h ${tone(i.bookedToday)}`} style={{ fontSize: 14 }}>
                  {inr(i.bookedToday)}
                </span>
                <span className={`m e big ${stale ? 'mut' : tone(v)}`}>{inr(v)}</span>
                <span className="mut" style={{ justifySelf: 'end' }}>
                  <Ico name="right" size={18} />
                </span>
              </button>
            )
          })}
          {tape}
          <ClosedToday rows={closed} tz={tz} />
        </div>
      </div>
    </>
  )
}
