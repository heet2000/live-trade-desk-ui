import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'

import { instrument, trade } from '../../test/liveData'
import { CloseTradeDialog } from './Dialogs'

const goldInstrument = (open: number) => {
  const openTrade = trade({
    tradeKey: 'xr-1',
    qty: open,
    qtyOpened: open,
    entry: 4200,
    stop: 4150,
  })
  const market = instrument({
    instrumentId: 'FX-XAUUSD',
    name: 'XAU/USD',
    unit: 'oz',
    priceDecimals: 2,
    tickSize: 0.01,
    pointValue: 90,
    last: 4210,
    trades: [openTrade],
  })
  return { instrument: market, trade: openTrade }
}
const petal = (open: number) => {
  const openTrade = trade({ qty: open, qtyOpened: open })
  return { instrument: instrument({ trades: [openTrade] }), trade: openTrade }
}

function partClose({
  instrument: market,
  trade: openTrade,
}: {
  instrument: ReturnType<typeof instrument>
  trade: ReturnType<typeof trade>
}) {
  const onConfirm = vi.fn<(qty: number | null) => void>()
  const view = render(
    <CloseTradeDialog
      instrument={market}
      trade={openTrade}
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
    const { onConfirm, user, shown, staysOpen } = partClose(goldInstrument(1.4))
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
    const { onConfirm, user, shown, staysOpen } = partClose(goldInstrument(3.57))
    for (let index = 0; index < 5; index++) await user.click(screen.getByRole('button', { name: 'More' }))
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
    for (let index = 0; index < 9; index++) await user.click(screen.getByRole('button', { name: 'More' }))
    expect(shown()).toBe('9 g')
    for (let index = 0; index < 9; index++) await user.click(screen.getByRole('button', { name: 'Less' }))
    expect(shown()).toBe('1 g')
  })

  it('follows the open quantity when it shrinks while the dialog is open', async () => {
    const big = petal(10)
    const { user, shown, view, onConfirm } = partClose(big)
    for (let index = 0; index < 4; index++) await user.click(screen.getByRole('button', { name: 'More' }))
    expect(shown()).toBe('9 g')
    const small = petal(4)
    view.rerender(
      <CloseTradeDialog
        instrument={small.instrument}
        trade={small.trade}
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
  const { instrument, trade } = goldInstrument(0.8)
  render(
    <CloseTradeDialog
      instrument={instrument}
      trade={trade}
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
