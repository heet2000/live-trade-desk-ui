import { useLive } from './store'
import type { StreamMessage } from './types'

type Decoded =
  { ok: true; msg: StreamMessage; decodeMs: number; bytes: number } | { ok: false; error: string }

/**
 * WebSocket client for the BFF stream.
 * - Frames are decoded in a Web Worker (MessagePack or JSON), so the main thread only applies small deltas.
 * - Every delta must have seq = last + 1; after a gap the client asks for a fresh snapshot ("resync").
 * - Pings measure the clock offset to the server so tick-to-screen latency is correct.
 * - Reconnects with backoff and resyncs on reconnect.
 */
export class LiveStream {
  private ws: WebSocket | null = null
  private worker: Worker
  private seq = 0
  private closed = false
  private retry = 0
  private offsetMs = 0
  private pingTimer: number | undefined
  private statsTimer: number | undefined
  private latencies: number[] = []
  private deltaTimes: number[] = []
  private bytes: { t: number; n: number }[] = []

  private readonly rate: number
  private readonly codec: 'msgpack' | 'json'

  constructor(rate: number, codec: 'msgpack' | 'json') {
    this.rate = rate
    this.codec = codec
    this.worker = new Worker(new URL('./decode.worker.ts', import.meta.url), { type: 'module' })
    this.worker.onmessage = (e: MessageEvent<Decoded>) => {
      this.onDecoded(e.data)
    }
  }

  connect(): void {
    this.closed = false
    const proto = location.protocol === 'https:' ? 'wss' : 'ws'
    const ws = new WebSocket(`${proto}://${location.host}/api/ws/stream`)
    ws.binaryType = 'arraybuffer'
    this.ws = ws
    useLive.getState().setHealth({ status: this.retry ? 'reconnecting' : 'connecting', codec: this.codec })
    ws.onopen = () => {
      this.retry = 0
      ws.send(JSON.stringify({ type: 'hello', codec: this.codec, rate: this.rate }))
      this.ping()
      this.pingTimer = window.setInterval(() => {
        this.ping()
      }, 10_000)
      this.statsTimer = window.setInterval(() => {
        this.publishStats()
      }, 1_000)
    }
    ws.onmessage = (e: MessageEvent<ArrayBuffer | string>) => {
      this.worker.postMessage(e.data, typeof e.data === 'string' ? [] : [e.data])
    }
    ws.onclose = () => {
      window.clearInterval(this.pingTimer)
      window.clearInterval(this.statsTimer)
      if (this.closed) return
      useLive.getState().setHealth({ status: 'reconnecting' })
      const delay = Math.min(10_000, 500 * 2 ** this.retry++)
      window.setTimeout(() => {
        if (!this.closed) this.connect()
      }, delay)
    }
  }

  close(): void {
    this.closed = true
    window.clearInterval(this.pingTimer)
    window.clearInterval(this.statsTimer)
    this.ws?.close()
    this.worker.terminate()
    useLive.getState().setHealth({ status: 'offline' })
  }

  private send(msg: object): void {
    if (this.ws?.readyState === WebSocket.OPEN) this.ws.send(JSON.stringify(msg))
  }

  private ping(): void {
    this.send({ type: 'ping', t: Date.now() })
  }

  private resync(): void {
    const h = useLive.getState().health
    useLive.getState().setHealth({ gaps: h.gaps + 1, resyncs: h.resyncs + 1 })
    this.send({ type: 'resync' })
  }

  private onDecoded(d: Decoded): void {
    if (!d.ok) {
      console.error('stream decode failed', d.error)
      return
    }
    const now = Date.now()
    this.bytes.push({ t: now, n: d.bytes })
    const msg = d.msg
    const live = useLive.getState()
    switch (msg.type) {
      case 'snapshot':
        this.seq = msg.seq
        live.setSnapshot(msg.data)
        live.setHealth({ status: 'live', seq: msg.seq, decodeMs: d.decodeMs })
        break
      case 'delta':
        if (msg.seq !== this.seq + 1) {
          this.resync()
          return
        }
        this.seq = msg.seq
        live.apply(msg.changes)
        this.deltaTimes.push(now)
        if (msg.event_ms) this.latencies.push(now + this.offsetMs - msg.event_ms)
        live.setHealth({ seq: msg.seq, decodeMs: d.decodeMs })
        break
      case 'hb':
        if (msg.seq !== this.seq) this.resync()
        break
      case 'pong': {
        const rtt = now - msg.t
        this.offsetMs = msg.server_ms - (msg.t + rtt / 2)
        break
      }
    }
  }

  private publishStats(): void {
    const now = Date.now()
    this.deltaTimes = this.deltaTimes.filter((t) => now - t < 5_000)
    this.bytes = this.bytes.filter((b) => now - b.t < 5_000)
    this.latencies = this.latencies.slice(-100)
    const sorted = this.latencies.slice().sort((a, b) => a - b)
    const p95 = sorted.length ? (sorted[Math.floor(sorted.length * 0.95)] ?? null) : null
    const last = this.latencies[this.latencies.length - 1] ?? null
    useLive.getState().setHealth({
      updatesPerSec: this.deltaTimes.length / 5,
      latencyMs: last === null ? null : Math.max(0, last),
      latencyP95: p95 === null ? null : Math.max(0, p95),
      bytesPerSec: this.bytes.reduce((s, b) => s + b.n, 0) / 5,
    })
  }
}
