import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'

import {
  Button,
  Checkbox,
  Chip,
  Dialog,
  DialogButtons,
  Figures,
  IconButton,
  Menu,
  MenuItem,
  MoreButton,
  ProgressBar,
  SelectField,
  TextField,
} from './index'

describe('the shared components', () => {
  it('a button never sends a form by accident, and has the look of its kind', () => {
    render(
      <>
        <Button>Later</Button>
        <Button kind="danger">Stop</Button>
        <Button kind="primary" type="submit">
          Save
        </Button>
        <IconButton label="Close panel" icon="x" />
      </>,
    )
    expect(screen.getByRole('button', { name: 'Later' })).toHaveAttribute('type', 'button')
    expect(screen.getByRole('button', { name: 'Stop' })).toHaveClass('button-danger')
    expect(screen.getByRole('button', { name: 'Save' })).toHaveAttribute('type', 'submit')
    expect(screen.getByRole('button', { name: 'Close panel' })).toHaveClass('icon-button')
  })

  it('a text field has its label, its note, and says when it is wrong', async () => {
    const change = vi.fn<(text: string) => void>()
    render(
      <TextField
        label="Stop"
        note="Must be below 9,820"
        invalid
        onChange={(event) => {
          change(event.target.value)
        }}
      />,
    )
    const input = screen.getByLabelText('Stop')
    expect(input).toHaveAccessibleDescription('Must be below 9,820')
    expect(input).toHaveAttribute('aria-invalid', 'true')
    await userEvent.type(input, '9')
    expect(change).toHaveBeenCalledWith('9')
  })

  it('two fields with the same label do not share their note', () => {
    render(
      <>
        <TextField label="Price" note="first" />
        <TextField label="Price" note="second" />
      </>,
    )
    const [first, second] = screen.getAllByLabelText('Price')
    expect(first).toHaveAccessibleDescription('first')
    expect(second).toHaveAccessibleDescription('second')
  })

  it('a list and a checkbox have their label', async () => {
    const tick = vi.fn<(checked: boolean) => void>()
    render(
      <>
        <SelectField label="Strategy">
          <option>One</option>
        </SelectField>
        <Checkbox onChange={tick}>Also pause</Checkbox>
      </>,
    )
    expect(screen.getByRole('combobox', { name: 'Strategy' })).toBeInTheDocument()
    await userEvent.click(screen.getByRole('checkbox', { name: 'Also pause' }))
    expect(tick).toHaveBeenCalledWith(true)
  })

  it('a chip keeps its word beside the colour', () => {
    render(
      <Chip tone="warn" dot>
        Paused
      </Chip>,
    )
    expect(screen.getByText('Paused')).toHaveAttribute('data-tone', 'warn')
  })

  it('a progress bar never goes over its end, and is empty without a total', () => {
    const { rerender } = render(<ProgressBar label="Sync" done={7} total={5} />)
    expect(screen.getByRole('progressbar', { name: 'Sync' })).toHaveAttribute('aria-valuenow', '100')
    rerender(<ProgressBar label="Sync" done={0} total={0} />)
    expect(screen.getByRole('progressbar', { name: 'Sync' })).toHaveAttribute('aria-valuenow', '0')
  })
})

describe('Dialog', () => {
  it('starts on Cancel, keeps Tab inside, and Esc cancels', async () => {
    const cancel = vi.fn<() => void>()
    const confirm = vi.fn<() => void>()
    render(
      <Dialog title="Close this trade?" text="It sells 3 g." onCancel={cancel}>
        <DialogButtons action="Close trade" onCancel={cancel} onConfirm={confirm} />
      </Dialog>,
    )
    expect(screen.getByRole('dialog', { name: 'Close this trade?' })).toHaveTextContent('It sells 3 g.')
    expect(screen.getByRole('button', { name: 'Cancel' })).toHaveFocus()
    await userEvent.tab()
    expect(screen.getByRole('button', { name: 'Close trade' })).toHaveFocus()
    await userEvent.tab()
    expect(screen.getByRole('button', { name: 'Cancel' })).toHaveFocus()
    await userEvent.keyboard('{Escape}')
    expect(cancel).toHaveBeenCalledTimes(1)
    expect(confirm).not.toHaveBeenCalled()
  })

  it('cannot be sent twice while it is busy', () => {
    render(<DialogButtons action="Close" busy onCancel={() => undefined} onConfirm={() => undefined} />)
    expect(screen.getByRole('button', { name: 'Sending…' })).toBeDisabled()
  })
})

describe('Menu', () => {
  it('moves with the arrows and closes with Esc', async () => {
    const close = vi.fn<() => void>()
    render(
      <Menu position={{ x: 0, y: 0 }} label="Tab" onClose={close}>
        <MenuItem onClick={() => undefined}>Move left</MenuItem>
        <MenuItem danger onClick={() => undefined}>
          Close all
        </MenuItem>
      </Menu>,
    )
    expect(screen.getByRole('menuitem', { name: 'Move left' })).toHaveFocus()
    await userEvent.keyboard('{ArrowDown}')
    expect(screen.getByRole('menuitem', { name: 'Close all' })).toHaveFocus()
    await userEvent.keyboard('{ArrowDown}')
    expect(screen.getByRole('menuitem', { name: 'Move left' })).toHaveFocus()
    await userEvent.keyboard('{Escape}')
    expect(close).toHaveBeenCalledTimes(1)
  })
})

describe('long lists and numbers', () => {
  it('loads more once per click, and goes when that was all', async () => {
    const fetchNextPage = vi.fn()
    const query = { hasNextPage: true, isFetchingNextPage: false, fetchNextPage }
    const { rerender } = render(<MoreButton query={query} />)
    await userEvent.click(screen.getByRole('button', { name: 'Show more' }))
    expect(fetchNextPage).toHaveBeenCalledTimes(1)
    rerender(<MoreButton query={{ ...query, isFetchingNextPage: true }} />)
    expect(screen.getByRole('button', { name: 'Loading…' })).toBeDisabled()
    rerender(<MoreButton query={{ ...query, hasNextPage: false }} />)
    expect(screen.queryByRole('button')).toBeNull()
  })

  it('puts each number under its name', () => {
    render(<Figures items={[{ label: 'Total', value: '−₹40', tone: 'negative' }]} />)
    expect(screen.getByText('Total').nextElementSibling).toHaveTextContent('−₹40')
    expect(screen.getByText('−₹40')).toHaveClass('number', 'negative')
  })
})
