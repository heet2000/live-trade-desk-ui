import { act, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { DeskStream, LIVE_CHANNEL, useDesk } from '@desk/live-stream'
import { FakeSocket } from '@desk/live-stream/testing'
import { DeskStreamContext } from '../../shared/stream'
import { instrument, snapshot } from '../../test/liveData'
import { mockApi, renderPage } from '../../test/mockPage'
import { LivePage } from './LivePage'
import { EMPTY_TABS, useTabs } from './tabs'

/** The page with a real desk WebSocket client over a fake socket; the server's frames come from the test. */
async function openLive(live = snapshot([instrument({ trades: [] })])) {
  mockApi({ 'GET /api/v1/live': live })
  const stream = new DeskStream({
    url: 'ws://test/api/v1/ws',
    worker: false,
    batch: 'none',
    WebSocketClass: FakeSocket as unknown as typeof WebSocket,
  })
  stream.connect()
  const socket = FakeSocket.last
  if (!socket) throw new Error('no socket')
  renderPage(
    <DeskStreamContext.Provider value={stream}>
      <LivePage />
    </DeskStreamContext.Provider>,
  )
  act(() => {
    socket.open()
  })
  await screen.findByRole('heading', { level: 1, name: 'Live paper trades' })
  let seq = 0
  const frame = (data = live) => {
    act(() => {
      socket.push({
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
      socket.push({ type: 'hb', at: Date.now() })
    })
  }
  const wait = (durationMs: number) => {
    act(() => {
      vi.advanceTimersByTime(durationMs)
    })
  }
  frame()
  return { socket, stream, frame, heartbeat, wait }
}

/** The notice over the chart; the state beside the tabs is shorter. */
const stopped = () => screen.queryByText(/^Prices stopped.*so this P&L is old/)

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
    for (let index = 0; index < 6; index++) {
      wait(10_000)
      heartbeat()
    }
    expect(stopped()).toBeNull()
  })

  it('says prices stopped when the backend says its feed is stale', async () => {
    const { frame } = await openLive()
    expect(stopped()).toBeNull()
    frame(snapshot([instrument({ trades: [] })], { feed: { status: 'stale', lastTickAt: null } }))
    expect(stopped()).toBeInTheDocument()
  })

  it('never says that stops are checked while the engine does not run', async () => {
    const { frame, socket } = await openLive()
    frame(snapshot([instrument({ trades: [] })], { feed: { status: 'offline', lastTickAt: null } }))
    expect(
      screen.getByText(/^The trading engine is not running, so nothing checks your stops and targets now\./),
    ).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Reconnect now' })).toBeNull() // it would not help
    // without a connection this page cannot know it any more
    act(() => {
      socket.drop()
    })
    expect(stopped()).toBeInTheDocument()
  })

  it('says prices stopped when the socket closes', async () => {
    const { socket } = await openLive()
    act(() => {
      socket.drop()
    })
    expect(stopped()).toBeInTheDocument()
    expect(screen.getByText('Trying again…')).toBeInTheDocument()
  })

  it('says prices stopped when an open socket has been silent for more than 25 s', async () => {
    const { wait } = await openLive()
    wait(20_000)
    expect(stopped()).toBeNull()
    wait(6_000)
    expect(stopped()).toBeInTheDocument()
  })
})
