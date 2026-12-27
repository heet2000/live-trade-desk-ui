import { fireEvent, screen, waitFor } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'

import { mockApi, renderPage } from '../test/utils'
import { KillSwitchDialog } from './KillSwitchDialog'

const preview = {
  positions: [
    {
      id: 7,
      symbol: 'XAU/USD',
      tag: 'A-NY',
      side: 1,
      size_oz: 12.5,
      entry: 2600,
      stop: 2590,
      target: 2630,
      last: 2605,
      unrealised: 62.5,
      r: 0.5,
      opened: 1,
    },
  ],
  orders: [
    { id: 3, tag: 'A-NY', side: -1, kind: 'stop', price: 2580, size_oz: 12.5, status: 'open', created_at: 1 },
  ],
  unrealised_total: 62.5,
  account_status: 'running',
}

describe('KillSwitchDialog', () => {
  it('lists what will be closed and needs STOP typed before it acts', async () => {
    const calls = mockApi({ 'GET /api/paper/kill-switch': preview, 'POST /api/paper/kill-switch': preview })
    const onClose = vi.fn()
    renderPage(<KillSwitchDialog open onClose={onClose} />)

    expect(await screen.findByText(/12\.50 oz @ 2,600\.00/)).toBeInTheDocument()
    expect(screen.getByText('+62.50')).toBeInTheDocument()
    const button = screen.getByRole('button', { name: 'Close all and stop' })
    expect(button).toBeDisabled()

    fireEvent.change(screen.getByLabelText('Type STOP to confirm'), { target: { value: 'stop' } })
    expect(button).toBeDisabled()
    fireEvent.change(screen.getByLabelText('Type STOP to confirm'), { target: { value: 'STOP' } })
    expect(button).toBeEnabled()
    fireEvent.click(button)

    await waitFor(() => {
      expect(onClose).toHaveBeenCalled()
    })
    expect(calls.find((c) => c.method === 'POST')?.body).toEqual({ confirm: 'STOP' })
  })
})
