import { act, fireEvent, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { useDesk, type LiveSnapshot } from '@desk/live-stream'
import { snapshot } from '../test/liveData'
import { mockApi, renderPage, reply } from '../test/mockPage'
import { PLAN_B } from '../test/strategyData'
import { KillSwitchButton, StartAgainButton } from './KillSwitch'
import { ToastView } from './ToastView'
import { useToast } from './toastStore'

const STOP = 'POST /api/v1/live/kill-switch'

beforeEach(() => {
  vi.useFakeTimers({ shouldAdvanceTime: true })
  useDesk.getState().reset()
  useToast.getState().dismiss()
})
afterEach(() => {
  vi.useRealTimers()
})

function open(routes: Record<string, unknown>, live: LiveSnapshot = snapshot()) {
  const calls = mockApi({ 'GET /api/v1/strategies': [PLAN_B], ...routes })
  useDesk.getState().seedLive(live)
  renderPage(
    <>
      <KillSwitchButton />
      <ToastView />
    </>,
  )
  fireEvent.click(screen.getByRole('button', { name: 'Kill switch' }))
  return { calls, dialog: within(screen.getByRole('dialog', { name: 'Stop all trading?' })) }
}
const posts = (calls: ReturnType<typeof mockApi>) => calls.filter((call) => call.method === 'POST')
const wait = (durationMs: number) => {
  act(() => {
    vi.advanceTimersByTime(durationMs)
  })
}
const hold = (button: HTMLElement, durationMs = 2_000) => {
  fireEvent.pointerDown(button, { button: 0 })
  wait(durationMs)
  fireEvent.pointerUp(button)
}

describe('Kill switch', () => {
  it('needs two seconds of holding, then stops until a person starts it again and keeps the trades', async () => {
    const { calls, dialog } = open({ [STOP]: { accepted: [] } })
    expect(dialog.getByText('Open trades (1 now)')).toBeInTheDocument()
    expect(dialog.getByRole('radio', { name: 'Keep them, stops stay on' })).toBeChecked()
    const button = dialog.getByRole('button', { name: 'Hold for 2 seconds to stop' })
    fireEvent.click(button)
    hold(button, 1_500)
    wait(5_000)
    expect(posts(calls)).toHaveLength(0)
    hold(button)
    await waitFor(() => {
      expect(posts(calls)[0]?.body).toEqual({ confirm: 'STOP', closeTrades: false, untilResumed: true })
    })
    expect(posts(calls)[0]?.headers.get('Idempotency-Key')).toMatch(/^[0-9a-f-]{36}$/)
    await waitFor(() => {
      expect(document.querySelector('.toast')).toHaveTextContent('Trading is stopped.')
    })
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('closes the open trades only when asked', async () => {
    const { calls, dialog } = open({ [STOP]: { accepted: ['gp-1'] } })
    fireEvent.click(dialog.getByRole('radio', { name: 'Close them at the market price' }))
    const button = dialog.getByRole('button', { name: /^Hold/ })
    fireEvent.keyDown(button, { key: 'Enter' }) // the keyboard holds it too
    wait(2_000)
    fireEvent.keyUp(button, { key: 'Enter' })
    await waitFor(() => {
      expect(posts(calls)[0]?.body).toMatchObject({ closeTrades: true })
    })
    await waitFor(() => {
      expect(document.querySelector('.toast')).toHaveTextContent('1 trade is closing at the market price.')
    })
  })

  it('holding it twice sends it once', async () => {
    const { calls, dialog } = open({ [STOP]: { accepted: [] } })
    const button = dialog.getByRole('button', { name: /^Hold/ })
    hold(button)
    hold(button)
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).toBeNull()
    })
    expect(posts(calls)).toHaveLength(1)
  })

  it('Keep trading changes nothing', () => {
    const { calls, dialog } = open({ [STOP]: { accepted: [] } })
    fireEvent.click(dialog.getByRole('button', { name: 'Keep trading' }))
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(posts(calls)).toHaveLength(0)
  })

  it('cannot be used with an older backend: that one would close trades that should stay', () => {
    const { strategiesPaused, ...older } = snapshot()
    expect(strategiesPaused).toBe(0)
    const { calls, dialog } = open({ [STOP]: { accepted: ['gp-1'] } }, older)
    expect(dialog.getByRole('alert')).toHaveTextContent('The kill switch needs a newer backend.')
    const button = dialog.getByRole('button', { name: /^Hold/ })
    expect(button).toBeDisabled()
    hold(button)
    expect(posts(calls)).toHaveLength(0)
  })

  it('shows a coded answer as it is, and stays open', async () => {
    const { dialog } = open({
      [STOP]: reply(503, { detail: { code: 'ENGINE_OFFLINE', message: 'The paper engine is not running.' } }),
    })
    hold(dialog.getByRole('button', { name: /^Hold/ }))
    expect(await dialog.findByText('The paper engine is not running.')).toBeInTheDocument()
  })
})

describe('Start again', () => {
  const start = (answer: unknown) => {
    const calls = mockApi({ 'POST /api/v1/live/resume': answer })
    renderPage(
      <>
        <StartAgainButton />
        <ToastView />
      </>,
    )
    fireEvent.click(screen.getByRole('button', { name: 'Start again' }))
    return calls
  }

  it('starts every strategy and says so', async () => {
    const calls = start({ strategies: ['gold-petal-plan-b'] })
    await waitFor(() => {
      expect(document.querySelector('.toast')).toHaveTextContent('Trading is on again.')
    })
    expect(posts(calls).map((call) => call.url)).toEqual(['/api/v1/live/resume'])
  })

  it('says when it did not work', async () => {
    start(reply(500, { detail: 'not now' }))
    await waitFor(() => {
      expect(document.querySelector('.toast')).toHaveTextContent('Could not start again. not now')
    })
  })
})
