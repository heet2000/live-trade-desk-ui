import { encode } from '@msgpack/msgpack'

import type { Snapshot } from './types'

/** A WebSocket stand-in for tests: records what the client sends and lets the test push frames. */
export class FakeSocket {
  static last: FakeSocket | null = null
  readyState = 0
  binaryType = 'blob'
  sent: unknown[] = []
  onopen: (() => void) | null = null
  onmessage: ((e: { data: ArrayBuffer | string }) => void) | null = null
  onclose: (() => void) | null = null
  readonly url: string
  constructor(url: string) {
    this.url = url
    FakeSocket.last = this
  }
  send(data: string) {
    this.sent.push(JSON.parse(data))
  }
  close() {
    this.readyState = 3
  }
  open() {
    this.readyState = 1
    this.onopen?.()
  }
  /** The server went away. */
  drop() {
    this.readyState = 3
    this.onclose?.()
  }
  push(frame: object) {
    const bytes = encode(frame)
    this.onmessage?.({ data: bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) })
  }
}

export function snapshot(): Snapshot {
  return {
    seq: 10,
    generated_ms: 1,
    header: {
      symbol: 'XAU/USD',
      subtitle: 'Spot gold · 5-minute',
      last_price: 2600,
      change: 5,
      change_pct: 0.2,
      session: 'New York',
      session_open: true,
      engine_status: 'running',
      paused_reason: null,
      sim_ms: 1_700_000_000_000,
      speed: 60,
      source: 'replay',
    },
    kpis: {
      equity: 100_000,
      day_pnl: 0,
      day_pnl_pct: 0,
      open_risk_pct: 0,
      open_positions: 0,
      win_rate_30d: null,
      trades_30d: 0,
      max_dd_pct: 0,
      dd_limit_pct: 25,
      sharpe_oos: null,
      wf_windows: null,
    },
    chart: {
      timeframe: '5m',
      candles: [
        [100, 1, 2, 0.5, 1.5],
        [400, 1.5, 2, 1, 1.8],
      ],
      ema9: [[400, 1.6]],
      ema15: [[400, 1.55]],
      forming: null,
      markers: [],
      levels: [],
    },
    signals: [],
    positions: [],
    closed_today: { count: 0, pnl: 0 },
    equity_30d: [['2025-01-01', 100_000]],
    risk: {
      daily_loss_used_pct: 0,
      daily_loss_limit_pct: 3,
      trades_today: 0,
      max_trades_per_day: 4,
      open_risk_pct: 0,
      max_risk_per_trade_pct: 2,
      drawdown_pct: 0,
      drawdown_halt_pct: 25,
    },
    stream: { rate_hz: 6, msgpack: true, targets: { snapshot_ms: 100, tick_to_screen_ms: 250 } },
    account: { status: 'running', paused_reason: null },
  }
}
