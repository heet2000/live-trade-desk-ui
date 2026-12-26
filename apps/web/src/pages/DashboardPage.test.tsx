import { screen } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { useLive } from '@desk/live-stream'
import { snapshot } from '@desk/live-stream/testing'
import { mockApi, renderPage } from '../test/utils'
import { DashboardPage } from './DashboardPage'

// Canvas charts do not run in jsdom; they are covered by the Playwright test.
vi.mock('@desk/charts', async (orig) => ({
  ...(await orig<typeof import('@desk/charts')>()),
  CandleChart: () => <div>candle chart</div>,
  SeriesChart: () => <div>equity chart</div>,
}))

describe('DashboardPage', () => {
  beforeEach(() => {
    useLive.getState().reset()
  })

  it('renders the snapshot, then live deltas, view only', async () => {
    const snap = snapshot()
    mockApi({
      'GET /api/bff/dashboard': snap,
    })
    renderPage(<DashboardPage />)

    expect(await screen.findByTestId('last-price')).toHaveTextContent('2,600.00')
    expect(screen.getByText('100,000.00')).toBeInTheDocument()
    expect(screen.getByText('candle chart')).toBeInTheDocument()

    useLive.getState().apply({ header: { last_price: 2612.4 } })
    expect(await screen.findByText('2,612.40')).toBeInTheDocument()

    // the replay speed is shown, not changed here; the kill switch lives in the left rail
    expect(screen.getByText(/^Replay \d+x$/)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Kill switch' })).toBeNull()
    expect(screen.queryByRole('group', { name: 'Replay speed' })).toBeNull()
  })
})
