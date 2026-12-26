import { encode } from '@msgpack/msgpack'
import { beforeEach, describe, expect, it } from 'vitest'

import { addMarkers, barsKey, foldBars, LIVE_CHANNEL, parseChannel, reduceFrame, useDesk } from './desk-store'
import { DeskStream } from './desk-stream'
import type { DeskBar, DeskMarker } from './desk-types'

const bar = (t: number, c: number): DeskBar => ({ t, o: c, h: c + 1, l: c - 1, c })

/** A WebSocket stand-in: records what the client sends and lets the test push frames. */
class FakeSocket {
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
  push(frame: object) {
    const bytes = encode(frame)
    this.onmessage?.({ data: bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) })
  }
}

function stream() {
  const s = new DeskStream({
    url: 'ws://test/api/v1/ws',
    worker: false,
    batch: 'none',
    WebSocketImpl: FakeSocket as unknown as typeof WebSocket,
  })
  s.connect()
  const sock = FakeSocket.last
  if (!sock) throw new Error('no socket')
  return { s, sock }
}

describe('desk store', () => {
  beforeEach(() => {
    useDesk.getState().reset()
  })

  it('parses channel names', () => {
    expect(parseChannel('live:summary')).toEqual([null, 'live'])
    expect(parseChannel('terminal:summary')).toBeNull()
    expect(parseChannel('strategy:gold-dual-regime:levels')).toEqual(['gold-dual-regime', 'levels'])
    expect(parseChannel('strategy:x:bars:15m')).toEqual(['x', 'bars', '15m'])
    expect(parseChannel('strategy:x:bars:3m')).toBeNull()
    expect(parseChannel('alerts')).toBeNull()
  })

  it('folds closed candles: appends newer, replaces the last, ignores older', () => {
    let b = foldBars(undefined, [bar(900, 1), bar(1800, 2)], bar(2700, 3))
    expect(b.candles.map((c) => c.t)).toEqual([900, 1800])
    expect(b.forming?.t).toBe(2700)
    b = foldBars(b, [bar(1800, 5), bar(900, 9), bar(2700, 4)], null)
    expect(b.candles.map((c) => [c.t, c.c])).toEqual([
      [900, 1],
      [1800, 5],
      [2700, 4],
    ])
    expect(b.forming).toBeNull()
    // a forming candle that is not newer than the last closed one is dropped
    expect(foldBars(b, [], bar(2700, 1)).forming).toBeNull()
    expect(b.snap).toBe(0)
  })

  it('keeps one marker per position and kind, in time order', () => {
    const m = (positionKey: string, kind: 'entry' | 'exit', time: number): DeskMarker => ({
      positionKey,
      kind,
      time,
      side: 1,
      price: 1,
      tag: 'T',
    })
    const out = addMarkers(
      [m('a', 'entry', 10)],
      [m('a', 'entry', 10), m('a', 'exit', 30), m('b', 'entry', 20)],
    )
    expect(out.map((x) => `${x.positionKey}:${x.kind}`)).toEqual(['a:entry', 'b:entry', 'a:exit'])
  })

  it('a P&L frame changes only that strategy and keeps other slices', () => {
    const s0 = useDesk.getState()
    const s1 = reduceFrame(s0, 'strategy:a:pnl', 'delta', { mtm: 5 })
    expect(s1.pnl).toEqual({ a: { mtm: 5 } })
    expect(s1.positions).toBe(s0.positions)
    const s2 = reduceFrame(s1, 'strategy:a:trades', 'snapshot', [])
    const s3 = reduceFrame(s2, 'nonsense', 'delta', {})
    expect(s3).toBe(s2)
  })
})

describe('desk stream', () => {
  beforeEach(() => {
    useDesk.getState().reset()
  })

  it('a live:summary frame replaces Live trades whole and notes when it arrived', () => {
    const s0 = useDesk.getState()
    const snap = {
      asOf: 'x',
      currency: 'INR',
      feed: { status: 'live', lastTickAt: null },
      strategiesRunning: 0,
      instruments: [],
    }
    const s1 = reduceFrame(s0, LIVE_CHANNEL, 'snapshot', snap)
    expect(s1.live).toBe(snap)
    expect(s1.liveAt).toBeGreaterThan(0)
    expect(s1.pnl).toBe(s0.pnl)
  })

  it('seeds Live trades from the REST snapshot', () => {
    const snap = {
      asOf: 'x',
      currency: 'INR' as const,
      feed: { status: 'live' as const, lastTickAt: null },
      strategiesRunning: 1,
      instruments: [],
    }
    useDesk.getState().seedLive(snap)
    expect(useDesk.getState().live).toBe(snap)
  })

  it('subscribes once per channel, re-subscribes after reconnect, unsubscribes the last user', () => {
    const { s, sock } = stream()
    const off1 = s.subscribe(['live:summary', 'strategy:a:pnl'])
    const off2 = s.subscribe(['strategy:a:pnl'])
    expect(sock.sent).toEqual([]) // not open yet
    sock.open()
    expect(sock.sent[0]).toEqual({ op: 'subscribe', channels: ['live:summary', 'strategy:a:pnl'] })
    expect(useDesk.getState().status).toBe('live')
    off2()
    expect(sock.sent.some((m) => (m as { op: string }).op === 'unsubscribe')).toBe(false)
    off1()
    expect(sock.sent.at(-1)).toEqual({ op: 'unsubscribe', channels: ['live:summary', 'strategy:a:pnl'] })
    expect(s.channels()).toEqual([])
    s.close()
    expect(useDesk.getState().status).toBe('offline')
  })

  it('applies a snapshot then deltas, and asks for a resync after a gap', () => {
    const { s, sock } = stream()
    sock.open()
    s.subscribe(['strategy:a:bars:15m', 'strategy:a:pnl'])
    sock.push({ ch: 'strategy:a:pnl', seq: 4, type: 'delta', at: Date.now(), data: { mtm: 1 } }) // before snapshot
    expect(useDesk.getState().pnl.a).toBeUndefined()
    sock.push({
      ch: 'strategy:a:bars:15m',
      seq: 1,
      type: 'snapshot',
      at: Date.now(),
      data: { timeframe: '15m', candles: [bar(900, 1)], forming: bar(1800, 2) },
    })
    sock.push({
      ch: 'strategy:a:bars:15m',
      seq: 2,
      type: 'delta',
      at: Date.now(),
      data: { closed: [bar(1800, 3)], forming: null },
    })
    const b = useDesk.getState().bars[barsKey('a', '15m')]
    expect(b?.candles.map((c) => c.c)).toEqual([1, 3])
    expect(b?.snap).toBe(1)

    sock.push({
      ch: 'strategy:a:bars:15m',
      seq: 4,
      type: 'delta',
      at: Date.now(),
      data: { closed: [], forming: null },
    })
    expect(sock.sent.at(-1)).toEqual({ op: 'resync', channel: 'strategy:a:bars:15m' })
    expect(useDesk.getState().stats.gaps).toBe(1)
    // deltas are ignored until the snapshot answers the resync
    sock.push({
      ch: 'strategy:a:bars:15m',
      seq: 5,
      type: 'delta',
      at: Date.now(),
      data: { closed: [bar(9000, 9)], forming: null },
    })
    expect(useDesk.getState().bars[barsKey('a', '15m')]?.candles).toHaveLength(2)
    sock.push({
      ch: 'strategy:a:bars:15m',
      seq: 6,
      type: 'snapshot',
      at: Date.now(),
      data: { timeframe: '15m', candles: [bar(900, 1), bar(1800, 3), bar(2700, 4)], forming: null },
    })
    sock.push({
      ch: 'strategy:a:bars:15m',
      seq: 7,
      type: 'delta',
      at: Date.now(),
      data: { closed: [bar(3600, 5)], forming: null },
    })
    expect(useDesk.getState().bars[barsKey('a', '15m')]?.candles.map((c) => c.t)).toEqual([
      900, 1800, 2700, 3600,
    ])
    s.close()
  })

  it('ignores frames for channels it no longer wants, and errors are counted', () => {
    const { s, sock } = stream()
    sock.open()
    const off = s.subscribe(['strategy:a:levels'])
    off()
    sock.push({ ch: 'strategy:a:levels', seq: 1, type: 'snapshot', at: Date.now(), data: [] })
    expect(useDesk.getState().levels.a).toBeUndefined()
    sock.push({
      ch: 'strategy:zz:pnl',
      type: 'error',
      at: Date.now(),
      data: { code: 'NOT_FOUND', message: 'x' },
    })
    expect(useDesk.getState().stats.errors).toBe(1)
    sock.push({ type: 'pong', t: Date.now() - 10, at: Date.now() })
    s.close()
  })

  it('seeds a strategy tab from the REST snapshot', () => {
    useDesk.getState().seedTab({
      strategy: {
        strategyId: 'a',
        name: 'A',
        state: 'PAPER_TRADING',
        version: 1,
        timeframe: '15m',
        liveTimeframes: [],
      },
      deployment: {} as never,
      instrument: {} as never,
      bars: { timeframe: '15m', candles: [bar(900, 1)], forming: null },
      markers: [],
      positions: [],
      levels: [{ positionKey: 'p', tag: 'T', side: 1, entry: 1, stop: 0.5, target: null }],
      pnl: { mtm: 2 },
      orders: [],
      signals: [],
      today: [],
      asOf: '2024-01-01T00:00:00Z',
    })
    const st = useDesk.getState()
    expect(st.bars[barsKey('a', '15m')]?.candles).toHaveLength(1)
    expect(st.levels.a?.[0]?.stop).toBe(0.5)
    expect(st.pnl.a?.mtm).toBe(2)
  })
})
