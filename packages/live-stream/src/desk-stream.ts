import { decode } from '@msgpack/msgpack'

import { useDesk } from './desk-store'
import type { DeskFrame, DeskRequest } from './desk-types'

type Decoded = { ok: true; message: DeskFrame } | { ok: false; error: string }
type Applied = Pick<Extract<DeskFrame, { seq: number }>, 'ch' | 'type' | 'data'>

export interface DeskStreamOptions {
  codec?: 'msgpack' | 'json'
  /** Full ws:// URL; defaults to /api/v1/ws on this host. */
  url?: string
  /** Decode frames in a Web Worker (default when Workers exist) or on the main thread (tests). */
  worker?: boolean
  /** Apply decoded frames once per animation frame (default) or at once (tests). */
  batch?: 'frame' | 'none'
  WebSocketClass?: typeof WebSocket
}

/**
 * Client of the multiplexed desk WebSocket (`/api/v1/ws`).
 *
 * - Screens call `subscribe(channels)` and get back an unsubscribe function; channels are ref-counted,
 *   so two components that need the same channel share it, and the server only hears about the first
 *   subscribe and the last unsubscribe.
 * - Frames are decoded in a Web Worker and applied to the `useDesk` store once per animation frame.
 * - Each channel's `seq` must go up by one; after a gap the client asks for that channel's snapshot.
 * - Reconnects with backoff and subscribes again to everything the screen still needs.
 * - Has one socket at most. A socket reports its close late, so events of an older one are ignored.
 */
export class DeskStream {
  private socket: WebSocket | null = null
  private worker: Worker | null = null
  private retryTimer: ReturnType<typeof setTimeout> | undefined
  private retry = 0
  private readonly refs = new Map<string, number>()
  private readonly seq = new Map<string, number>()
  private readonly resyncing = new Set<string>()
  private queue: Applied[] = []
  private scheduled = false
  private pingTimer: ReturnType<typeof setInterval> | undefined
  private offsetMs = 0
  private latencies: number[] = []
  private readonly options: Required<Omit<DeskStreamOptions, 'url' | 'WebSocketClass'>> &
    Pick<DeskStreamOptions, 'url' | 'WebSocketClass'>

  constructor(options: DeskStreamOptions = {}) {
    this.options = {
      codec: options.codec ?? 'msgpack',
      worker: options.worker ?? typeof Worker !== 'undefined',
      batch: options.batch ?? 'frame',
      url: options.url,
      WebSocketClass: options.WebSocketClass,
    }
  }

  connect(): void {
    this.dropSocket()
    if (this.options.worker && !this.worker) {
      this.worker = new Worker(new URL('./decode.worker.ts', import.meta.url), { type: 'module' })
      this.worker.onmessage = (event: MessageEvent<Decoded>) => {
        this.onDecoded(event.data)
      }
    }
    const url =
      this.options.url ?? `${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/api/v1/ws`
    const SocketClass = this.options.WebSocketClass ?? WebSocket
    const socket = new SocketClass(this.options.codec === 'json' ? `${url}?codec=json` : url)
    socket.binaryType = 'arraybuffer'
    this.socket = socket
    useDesk.getState().setStatus(this.retry ? 'reconnecting' : 'connecting')
    socket.onopen = () => {
      if (this.socket !== socket) return
      this.retry = 0
      useDesk.getState().heard()
      this.seq.clear()
      this.resyncing.clear()
      useDesk.getState().setStatus('live')
      const channels = [...this.refs.keys()]
      if (channels.length) this.send({ op: 'subscribe', channels })
      this.ping()
      this.pingTimer = setInterval(() => {
        this.ping()
      }, 10_000)
    }
    socket.onmessage = (event: MessageEvent<ArrayBuffer | string>) => {
      if (this.socket !== socket) return
      if (this.worker) this.worker.postMessage(event.data, typeof event.data === 'string' ? [] : [event.data])
      else this.onDecoded(decodeInline(event.data))
    }
    socket.onclose = () => {
      if (this.socket !== socket) return
      clearInterval(this.pingTimer)
      useDesk.getState().setStatus('reconnecting')
      const delay = Math.min(10_000, 500 * 2 ** this.retry++)
      this.retryTimer = setTimeout(() => {
        this.connect()
      }, delay)
    }
  }

  /** Let go of the socket, its pings and a planned new try. */
  private dropSocket(): void {
    clearTimeout(this.retryTimer)
    clearInterval(this.pingTimer)
    const socket = this.socket
    this.socket = null
    socket?.close()
  }

  close(): void {
    this.dropSocket()
    this.worker?.terminate()
    this.worker = null
    useDesk.getState().setStatus('offline')
  }

  /** Channels the server is sending (for tests and the status chip). */
  channels(): string[] {
    return [...this.refs.keys()]
  }

  subscribe(channels: string[]): () => void {
    const added: string[] = []
    for (const ch of channels) {
      const users = this.refs.get(ch) ?? 0
      this.refs.set(ch, users + 1)
      if (users === 0) added.push(ch)
    }
    if (added.length) this.send({ op: 'subscribe', channels: added })
    let done = false
    return () => {
      if (done) return
      done = true
      const removed: string[] = []
      for (const ch of channels) {
        const users = (this.refs.get(ch) ?? 1) - 1
        if (users <= 0) {
          this.refs.delete(ch)
          this.seq.delete(ch)
          removed.push(ch)
        } else this.refs.set(ch, users)
      }
      if (removed.length) this.send({ op: 'unsubscribe', channels: removed })
    }
  }

  /** Apply queued frames now (tests; also used when the tab is hidden and rAF does not run). */
  flush(): void {
    this.scheduled = false
    if (!this.queue.length) return
    const frames = this.queue
    this.queue = []
    useDesk.getState().applyFrames(frames)
  }

  private send(message: DeskRequest): void {
    if (this.socket?.readyState === 1) this.socket.send(JSON.stringify(message))
  }

  private ping(): void {
    // eslint-disable-next-line id-length -- the backend's name for this key
    this.send({ op: 'ping', t: Date.now() })
  }

  private resync(ch: string): void {
    if (this.resyncing.has(ch)) return
    this.resyncing.add(ch)
    const stats = useDesk.getState().stats
    useDesk.getState().setStats({ gaps: stats.gaps + 1, resyncs: stats.resyncs + 1 })
    this.send({ op: 'resync', channel: ch })
  }

  private enqueue(applied: Applied): void {
    this.queue.push(applied)
    if (this.options.batch === 'none') {
      this.flush()
      return
    }
    if (this.scheduled) return
    this.scheduled = true
    const frameRequest = typeof requestAnimationFrame === 'function' && !document.hidden
    if (frameRequest) {
      requestAnimationFrame(() => {
        this.flush()
      })
    } else {
      setTimeout(() => {
        this.flush()
      }, 16)
    }
  }

  private onDecoded(decoded: Decoded): void {
    if (!decoded.ok) {
      console.error('desk stream decode failed', decoded.error)
      return
    }
    const message = decoded.message
    const now = Date.now()
    useDesk.getState().heard()
    switch (message.type) {
      case 'snapshot':
      case 'delta': {
        if (!this.refs.has(message.ch)) return // unsubscribed while the frame was on its way
        const last = this.seq.get(message.ch)
        if (message.type === 'delta') {
          if (last === undefined || this.resyncing.has(message.ch)) return // wait for the snapshot
          if (message.seq !== last + 1) {
            this.resync(message.ch)
            return
          }
        } else this.resyncing.delete(message.ch)
        this.seq.set(message.ch, message.seq)
        this.latencies.push(now + this.offsetMs - message.at)
        if (this.latencies.length > 200) this.latencies = this.latencies.slice(-100)
        this.enqueue({ ch: message.ch, type: message.type, data: message.data })
        if (this.latencies.length % 20 === 0) this.publishLatency()
        break
      }
      case 'error': {
        const stats = useDesk.getState().stats
        useDesk.getState().setStats({ errors: stats.errors + 1 })
        if (message.ch && message.data.code !== 'NOT_SUBSCRIBED')
          console.warn('desk channel refused', message.ch, message.data)
        break
      }
      case 'pong': {
        const roundTrip = now - message.t
        this.offsetMs = message.at - (message.t + roundTrip / 2)
        break
      }
      case 'hb':
        break
    }
  }

  private publishLatency(): void {
    const sorted = this.latencies.slice().sort((first, second) => first - second)
    const percentile95 = sorted[Math.floor(sorted.length * 0.95)] ?? null
    const last = this.latencies[this.latencies.length - 1] ?? null
    useDesk.getState().setStats({
      latencyMs: last === null ? null : Math.max(0, last),
      latencyPercentile95: percentile95 === null ? null : Math.max(0, percentile95),
    })
  }
}

function decodeInline(data: ArrayBuffer | string): Decoded {
  try {
    const message = (typeof data === 'string' ? JSON.parse(data) : decode(new Uint8Array(data))) as DeskFrame
    return { ok: true, message }
  } catch (error) {
    return { ok: false, error: String(error) }
  }
}
