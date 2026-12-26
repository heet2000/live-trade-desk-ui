/** BFF view models for the Live dashboard (see backend/app/bff/viewmodels.py). Times: epoch ms; candles: seconds. */

export type Candle = [t: number, o: number, h: number, l: number, c: number]
export type Point = [t: number, v: number]

export interface Header {
  symbol: string
  subtitle: string
  last_price: number | null
  change: number | null
  change_pct: number | null
  session: string
  session_open: boolean
  engine_status: string
  paused_reason: string | null
  sim_ms: number | null
  speed: number | null
  source: string
  engine_alive?: boolean
}

export interface Kpis {
  equity: number | null
  day_pnl: number | null
  day_pnl_pct: number | null
  open_risk_pct: number | null
  open_positions: number | null
  win_rate_30d: number | null
  trades_30d: number | null
  max_dd_pct: number | null
  dd_limit_pct: number | null
  sharpe_oos: number | null
  wf_windows: number | null
}

export interface Position {
  id: number | string
  symbol: string
  tag: string
  side: number
  size_oz: number | null
  entry: number | null
  stop: number | null
  target: number | null
  last: number | null
  unrealised: number | null
  r: number | null
  opened_ms: number | null
}

export interface SignalRow {
  id: string | number
  time_ms: number | null
  tag: string
  side: number
  price: number | null
  reason: string
  status: string
}

export interface Marker {
  t: number
  kind: 'entry' | 'exit'
  side: number
  price: number | null
  text: string
}

export interface Level {
  price: number
  label: string
  kind: 'order' | 'stop' | 'target' | 'entry'
}

export interface RiskBox {
  daily_loss_used_pct: number | null
  daily_loss_limit_pct: number
  trades_today: number
  max_trades_per_day: number
  open_risk_pct: number | null
  max_risk_per_trade_pct: number
  drawdown_pct: number | null
  drawdown_halt_pct: number
}

export interface Snapshot {
  seq: number
  generated_ms: number
  build_ms?: number
  header: Header
  kpis: Kpis
  chart: {
    timeframe: string
    candles: Candle[]
    ema9: Point[]
    ema15: Point[]
    forming: Candle | null
    markers: Marker[]
    levels: Level[]
  }
  signals: SignalRow[]
  positions: Position[]
  closed_today: { count: number; pnl: number | null }
  equity_30d: [string, number][]
  risk: RiskBox
  stream: { rate_hz: number; msgpack: boolean; targets: { snapshot_ms: number; tick_to_screen_ms: number } }
  account: { status: string; paused_reason: string | null }
}

export interface BacktestProgress {
  id: string
  status: string
  progress: number
  message: string
}

export interface Changes {
  header?: Partial<Header>
  kpis?: Partial<Kpis>
  forming?: Candle | null
  positions?: Position[]
  candles_add?: Candle[]
  ema9_add?: Point[]
  ema15_add?: Point[]
  signals_add?: SignalRow[]
  markers_add?: Marker[]
  closed_today?: { count: number; pnl: number | null } | null
  levels?: Level[]
  risk?: Partial<RiskBox>
  equity_add?: [string, number][]
  backtest?: BacktestProgress
}

export type StreamMessage =
  | { type: 'snapshot'; seq: number; sent_ms: number; data: Snapshot }
  | { type: 'delta'; seq: number; event_ms: number | null; sent_ms: number; changes: Changes }
  | { type: 'hb'; seq: number; sent_ms: number }
  | { type: 'pong'; t: number; server_ms: number }
