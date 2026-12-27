/** A trade of the multi-strategy journal (GET /api/v1/journal/entries), and the frames of the desk
 * WebSocket (`/api/v1/ws`). Times are ISO strings (UTC). */

export interface JournalEntryView {
  tradeId: number
  deploymentId: string
  strategyId: string
  strategyVersion: number
  mode: string
  instrumentId: string
  tag: string
  side: number
  qty: number
  entryAt: string
  entryPrice: number
  exitAt: string
  exitPrice: number
  exitReason: string
  rawExitReason: string
  rMultiple: number
  maeR: number
  mfeR: number
  slippage: number
  costs: number
  pnl: number
  signal: string
}

/** A frame from `/api/v1/ws`. */
export type DeskFrame =
  | { ch: string; seq: number; type: 'snapshot' | 'delta'; at: number; data: unknown }
  | { ch: string | null; type: 'error'; at: number; data: { code: string; message: string } }
  | { type: 'pong'; t: number; at: number }
  | { type: 'hb'; at: number }
