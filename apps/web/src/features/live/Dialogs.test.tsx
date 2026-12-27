import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'

import { instrument, trade } from '../../test/liveData'
import { CloseTradeDialog } from './Dialogs'

const xau = (open: number) => {
  const t = trade({
    tradeKey: 'xr-1',
    engine: 'xau-replay',
    qty: open,
    qtyOpened: open,
    entry: 4200,
    stop: 4150,
  })
  const inst = instrument({
    instrumentId: 'FX-XAUUSD',
    name: 'XAU/USD',
    unit: 'oz',
    priceDecimals: 2,
    tickSize: 0.01,
    pointValue: 90,
    last: 4210,
    trades: [t],
  })
  return { inst, t }
}
const petal = (open: number) => {
  const t = trade({ qty: open, qtyOpened: open })
  return { inst: instrument({ trades: [t] }), t }
}

function partClose({ inst, t }: { inst: ReturnType<typeof instrument>; t: ReturnType<typeof trade> }) {
  const onConfirm = vi.fn<(qty: number | null) => void>()
  const view = render(
    <CloseTradeDialog
      inst={inst}
      trade={t}
      part
      busy={false}
      onCancel={() => undefined}
      onConfirm={onConfirm}
    />,
  )
  const user = userEvent.setup()
  /** The amount the dialog will close, as its button says. */
  const shown = () => screen.getByRole('button', { name: /^Close / }).textContent.replace('Close ', '')
  const staysOpen = () => screen.getByText('Stays open').nextElementSibling?.textContent
  return { onConfirm, user, shown, staysOpen, view }
}

describe('closing part of a trade', () => {
  it('1.4 oz open: never offers less than 1 oz, and sends what it shows', async () => {
    const { onConfirm, user, shown, staysOpen } = partClose(xau(1.4))
    expect(shown()).toBe('1 oz')
    await user.click(screen.getByRole('button', { name: 'More' }))
    expect(shown()).toBe('1 oz')
    await user.click(screen.getByRole('button', { name: 'Less' }))
    expect(shown()).toBe('1 oz')
    expect(staysOpen()).toBe('0.4 oz')
    await user.click(screen.getByRole('button', { name: 'Close 1 oz' }))
    expect(onConfirm).toHaveBeenCalledWith(1)
  })

  it('3.57 oz open: shows rounded numbers and stops below the open quantity', async () => {
    const { onConfirm, user, shown, staysOpen } = partClose(xau(3.57))
    for (let i = 0; i < 5; i++) await user.click(screen.getByRole('button', { name: 'More' }))
    expect(shown()).toBe('3 oz')
    expect(staysOpen()).toBe('0.57 oz')
    await user.click(screen.getByRole('button', { name: 'Close 3 oz' }))
    expect(onConfirm).toHaveBeenCalledWith(3)
  })

  it('2 g open: only 1 g can be closed', async () => {
    const { user, shown, staysOpen } = partClose(petal(2))
    await user.click(screen.getByRole('button', { name: 'More' }))
    expect(shown()).toBe('1 g')
    expect(staysOpen()).toBe('1 g')
  })

  it('10 g open: starts at half and goes from 1 to 9 g', async () => {
    const { user, shown } = partClose(petal(10))
    expect(shown()).toBe('5 g')
    for (let i = 0; i < 9; i++) await user.click(screen.getByRole('button', { name: 'More' }))
    expect(shown()).toBe('9 g')
    for (let i = 0; i < 9; i++) await user.click(screen.getByRole('button', { name: 'Less' }))
    expect(shown()).toBe('1 g')
  })

  it('follows the open quantity when it shrinks while the dialog is open', async () => {
    const big = petal(10)
    const { user, shown, view, onConfirm } = partClose(big)
    for (let i = 0; i < 4; i++) await user.click(screen.getByRole('button', { name: 'More' }))
    expect(shown()).toBe('9 g')
    const small = petal(4)
    view.rerender(
      <CloseTradeDialog
        inst={small.inst}
        trade={small.t}
        part
        busy={false}
        onCancel={() => undefined}
        onConfirm={onConfirm}
      />,
    )
    expect(shown()).toBe('3 g')
    await user.click(screen.getByRole('button', { name: 'Close 3 g' }))
    expect(onConfirm).toHaveBeenCalledWith(3)
  })
})

it('says so when the trade shrinks to 1 unit or less while the dialog is open', () => {
  const onConfirm = vi.fn<(qty: number | null) => void>()
  const { inst, t } = xau(0.8)
  render(
    <CloseTradeDialog
      inst={inst}
      trade={t}
      part
      busy={false}
      onCancel={() => undefined}
      onConfirm={onConfirm}
    />,
  )
  expect(screen.getByRole('status')).toHaveTextContent(
    'Only 0.8 oz is open now, so only the whole trade can be closed.',
  )
  expect(screen.getByRole('button', { name: /^Close / })).toBeDisabled()
})
