import { decode } from '@msgpack/msgpack'

import { useDesk } from './desk-store'
import type { DeskFrame } from './desk-types'

type Decoded = { ok: true; msg: DeskFrame } | { ok: false; error: string }
interface Applied {
  ch: string
  type: 'snapshot' | 'delta'
  data: unknown
}

export interface DeskStreamOptions {
  codec?: 'msgpack' | 'json'
  /** Full ws:// URL; defaults to /api/v1/ws on this host. */
  url?: string
  /** Decode frames in a Web Worker (default when Workers exist) or on the main thread (tests). */
  worker?: boolean
  /** Apply decoded frames once per animation frame (default) or at once (tests). */
  batch?: 'frame' | 'none'
  WebSocketImpl?: typeof WebSocket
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
 */
export class DeskStream {
  private ws: WebSocket | null = null
  private worker: Worker | null = null
  private closed = true
  private retry = 0
  private readonly refs = new Map<string, number>()
  private readonly seq = new Map<string, number>()
  private readonly resyncing = new Set<string>()
  private queue: Applied[] = []
  private scheduled = false
  private pingTimer: ReturnType<typeof setInterval> | undefined
  private offsetMs = 0
  private latencies: number[] = []
  private readonly opts: Required<Omit<DeskStreamOptions, 'url' | 'WebSocketImpl'>> &
    Pick<DeskStreamOptions, 'url' | 'WebSocketImpl'>

  constructor(opts: DeskStreamOptions = {}) {
    this.opts = {
      codec: opts.codec ?? 'msgpack',
      worker: opts.worker ?? typeof Worker !== 'undefined',
      batch: opts.batch ?? 'frame',
      url: opts.url,
      WebSocketImpl: opts.WebSocketImpl,
    }
  }

  connect(): void {
    this.closed = false
    if (this.opts.worker && !this.worker) {
      this.worker = new Worker(new URL('./decode.worker.ts', import.meta.url), { type: 'module' })
      this.worker.onmessage = (e: MessageEvent<Decoded>) => {
        this.onDecoded(e.data)
      }
    }
    const url =
      this.opts.url ?? `${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/api/v1/ws`
    const Impl = this.opts.WebSocketImpl ?? WebSocket
    const ws = new Impl(this.opts.codec === 'json' ? `${url}?codec=json` : url)
    ws.binaryType = 'arraybuffer'
    this.ws = ws
    useDesk.getState().setStatus(this.retry ? 'reconnecting' : 'connecting')
    ws.onopen = () => {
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
    ws.onmessage = (e: MessageEvent<ArrayBuffer | string>) => {
      if (this.worker) this.worker.postMessage(e.data, typeof e.data === 'string' ? [] : [e.data])
      else this.onDecoded(decodeInline(e.data))
    }
    ws.onclose = () => {
      clearInterval(this.pingTimer)
      if (this.closed) return
      useDesk.getState().setStatus('reconnecting')
      const delay = Math.min(10_000, 500 * 2 ** this.retry++)
      setTimeout(() => {
        if (!this.closed) this.connect()
      }, delay)
    }
  }

  close(): void {
    this.closed = true
    clearInterval(this.pingTimer)
    this.ws?.close()
    this.ws = null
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
      const n = this.refs.get(ch) ?? 0
      this.refs.set(ch, n + 1)
      if (n === 0) added.push(ch)
    }
    if (added.length) this.send({ op: 'subscribe', channels: added })
    let done = false
    return () => {
      if (done) return
      done = true
      const removed: string[] = []
      for (const ch of channels) {
        const n = (this.refs.get(ch) ?? 1) - 1
        if (n <= 0) {
          this.refs.delete(ch)
          this.seq.delete(ch)
          removed.push(ch)
        } else this.refs.set(ch, n)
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

  private send(msg: object): void {
    if (this.ws?.readyState === 1) this.ws.send(JSON.stringify(msg))
  }

  private ping(): void {
    this.send({ op: 'ping', t: Date.now() })
  }

  private resync(ch: string): void {
    if (this.resyncing.has(ch)) return
    this.resyncing.add(ch)
    const s = useDesk.getState().stats
    useDesk.getState().setStats({ gaps: s.gaps + 1, resyncs: s.resyncs + 1 })
    this.send({ op: 'resync', channel: ch })
  }

  private enqueue(f: Applied): void {
    this.queue.push(f)
    if (this.opts.batch === 'none') {
      this.flush()
      return
    }
    if (this.scheduled) return
    this.scheduled = true
    const raf = typeof requestAnimationFrame === 'function' && !document.hidden
    if (raf) {
      requestAnimationFrame(() => {
        this.flush()
      })
    } else {
      setTimeout(() => {
        this.flush()
      }, 16)
    }
  }

  private onDecoded(d: Decoded): void {
    if (!d.ok) {
      console.error('desk stream decode failed', d.error)
      return
    }
    const msg = d.msg
    const now = Date.now()
    useDesk.getState().heard()
    switch (msg.type) {
      case 'snapshot':
      case 'delta': {
        if (!this.refs.has(msg.ch)) return // unsubscribed while the frame was on its way
        const last = this.seq.get(msg.ch)
        if (msg.type === 'delta') {
          if (last === undefined || this.resyncing.has(msg.ch)) return // wait for the snapshot
          if (msg.seq !== last + 1) {
            this.resync(msg.ch)
            return
          }
        } else this.resyncing.delete(msg.ch)
        this.seq.set(msg.ch, msg.seq)
        this.latencies.push(now + this.offsetMs - msg.at)
        if (this.latencies.length > 200) this.latencies = this.latencies.slice(-100)
        this.enqueue({ ch: msg.ch, type: msg.type, data: msg.data })
        if (this.latencies.length % 20 === 0) this.publishLatency()
        break
      }
      case 'error': {
        const s = useDesk.getState().stats
        useDesk.getState().setStats({ errors: s.errors + 1 })
        if (msg.ch && msg.data.code !== 'NOT_SUBSCRIBED')
          console.warn('desk channel refused', msg.ch, msg.data)
        break
      }
      case 'pong': {
        const rtt = now - msg.t
        this.offsetMs = msg.at - (msg.t + rtt / 2)
        break
      }
      case 'hb':
        break
    }
  }

  private publishLatency(): void {
    const sorted = this.latencies.slice().sort((a, b) => a - b)
    const p95 = sorted[Math.floor(sorted.length * 0.95)] ?? null
    const last = this.latencies[this.latencies.length - 1] ?? null
    useDesk.getState().setStats({
      latencyMs: last === null ? null : Math.max(0, last),
      latencyP95: p95 === null ? null : Math.max(0, p95),
    })
  }
}

function decodeInline(data: ArrayBuffer | string): Decoded {
  try {
    const msg = (typeof data === 'string' ? JSON.parse(data) : decode(new Uint8Array(data))) as DeskFrame
    return { ok: true, msg }
  } catch (err) {
    return { ok: false, error: String(err) }
  }
}
