import { act, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { DeskStream, LIVE_CHANNEL, useDesk } from '@desk/live-stream'
import { FakeSocket } from '@desk/live-stream/testing'
import { DeskStreamContext } from '../../shared/stream'
import { instrument, snapshot } from '../../test/liveData'
import { mockApi, renderPage } from '../../test/utils'
import { LivePage } from './LivePage'
import { EMPTY_TABS, useTabs } from './tabs'

/** The page with a real desk WebSocket client over a fake socket; the server's frames come from the test. */
async function openLive(snap = snapshot([instrument({ trades: [] })])) {
  mockApi({ 'GET /api/v1/live': snap })
  const stream = new DeskStream({
    url: 'ws://test/api/v1/ws',
    worker: false,
    batch: 'none',
    WebSocketImpl: FakeSocket as unknown as typeof WebSocket,
  })
  stream.connect()
  const sock = FakeSocket.last
  if (!sock) throw new Error('no socket')
  renderPage(
    <DeskStreamContext.Provider value={stream}>
      <LivePage />
    </DeskStreamContext.Provider>,
  )
  act(() => {
    sock.open()
  })
  await screen.findByRole('heading', { level: 1, name: 'Live paper trades' })
  let seq = 0
  const frame = (data = snap) => {
    act(() => {
      sock.push({
        ch: LIVE_CHANNEL,
        seq: ++seq,
        type: seq === 1 ? 'snapshot' : 'delta',
        at: Date.now(),
        data,
      })
    })
  }
  const heartbeat = () => {
    act(() => {
      sock.push({ type: 'hb', at: Date.now() })
    })
  }
  const wait = (ms: number) => {
    act(() => {
      vi.advanceTimersByTime(ms)
    })
  }
  frame()
  return { sock, stream, frame, heartbeat, wait }
}

const stopped = () => screen.queryByText(/Prices stopped/)

beforeEach(() => {
  vi.useFakeTimers({ shouldAdvanceTime: true })
  localStorage.clear()
  useDesk.getState().reset()
  useTabs.setState({ ...EMPTY_TABS })
})
afterEach(() => {
  vi.useRealTimers()
})

describe('prices stopped', () => {
  it('a closed market or no open trade: a minute without a frame, but with heartbeats, is not stopped', async () => {
    const { heartbeat, wait } = await openLive()
    for (let i = 0; i < 6; i++) {
      wait(10_000)
      heartbeat()
    }
    expect(stopped()).toBeNull()
  })

  it('says prices stopped when the backend says its feed is stale', async () => {
    const { frame } = await openLive()
    expect(stopped()).toBeNull()
    frame(snapshot([instrument({ trades: [] })], { feed: { status: 'stale', lastTickAt: null } }))
    expect(screen.getByText(/Prices stopped/)).toBeInTheDocument()
  })

  it('says prices stopped when the socket closes', async () => {
    const { sock } = await openLive()
    act(() => {
      sock.drop()
    })
    expect(screen.getByText(/Prices stopped/)).toBeInTheDocument()
    expect(screen.getByText('Trying again…')).toBeInTheDocument()
  })

  it('says prices stopped when an open socket has been silent for more than 25 s', async () => {
    const { wait } = await openLive()
    wait(20_000)
    expect(stopped()).toBeNull()
    wait(6_000)
    expect(screen.getByText(/Prices stopped/)).toBeInTheDocument()
  })
})
