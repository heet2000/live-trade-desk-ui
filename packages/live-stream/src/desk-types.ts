/** A frame from the desk WebSocket (`/api/v1/ws`). Times are milliseconds since 1970 (UTC). */
export type DeskFrame =
  | { ch: string; seq: number; type: 'snapshot' | 'delta'; at: number; data: unknown }
  | { ch: string | null; type: 'error'; at: number; data: { code: string; message: string } }
  | { type: 'pong'; time: number; at: number }
  | { type: 'hb'; at: number }
