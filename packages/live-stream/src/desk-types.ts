/** A frame from the desk WebSocket (`/api/v1/ws`). Times are milliseconds since 1970 (UTC). The backend sets the
 * names, also `t`: the time of the ping that a pong answers. */
export type DeskFrame =
  | { ch: string; seq: number; type: 'snapshot' | 'delta'; at: number; data: unknown }
  | { ch: string | null; type: 'error'; at: number; data: { code: string; message: string } }
  | { type: 'pong'; t: number; at: number }
  | { type: 'hb'; at: number }
