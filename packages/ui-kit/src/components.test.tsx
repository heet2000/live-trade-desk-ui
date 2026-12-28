import { act, fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { ApiError } from '@desk/api-client'
import {
  Button,
  Checkbox,
  Chip,
  ChoiceCards,
  Dialog,
  DialogButtons,
  FactList,
  Figures,
  HoldButton,
  Icon,
  IconButton,
  LoadError,
  Menu,
  MenuItem,
  Meter,
  MoreButton,
  Notice,
  ProgressBar,
  SearchField,
  SelectField,
  Switch,
  SwitchButton,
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

  it('renders chevrons in their named directions', () => {
    const { container } = render(
      <>
        <Icon name="chevronDown" />
        <Icon name="chevronUp" />
      </>,
    )
    const icons = container.querySelectorAll('svg.icon')
    expect(icons).toHaveLength(2)
    expect(icons[0]?.querySelector('path')).toHaveAttribute('d', 'm6 9 6 6 6-6')
    expect(icons[1]?.querySelector('path')).toHaveAttribute('d', 'm18 15-6-6-6 6')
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

describe('Menu on a page that is drawn again and again', () => {
  // Live prices draw the page many times a second, each time with a new onClose.
  it('keeps the focus where it is, and still closes with the newest onClose', async () => {
    const [first, second] = [vi.fn<() => void>(), vi.fn<() => void>()]
    const menu = (onClose: () => void) => (
      <Menu position={{ x: 0, y: 0 }} label="Tab" onClose={onClose}>
        <MenuItem onClick={() => undefined}>Move left</MenuItem>
        <MenuItem onClick={() => undefined}>Move right</MenuItem>
      </Menu>
    )
    const { rerender } = render(menu(first))
    await userEvent.keyboard('{ArrowDown}')
    rerender(menu(second))
    expect(screen.getByRole('menuitem', { name: 'Move right' })).toHaveFocus()
    fireEvent.pointerDown(document.body)
    expect(first).not.toHaveBeenCalled()
    expect(second).toHaveBeenCalledTimes(1)
  })
})

describe('HoldButton', () => {
  afterEach(() => {
    vi.useRealTimers()
  })

  it('runs only after two seconds without a break', () => {
    vi.useFakeTimers()
    const held = vi.fn<() => void>()
    render(<HoldButton onHeld={held}>Stop</HoldButton>)
    const button = screen.getByRole('button', { name: 'Stop' })
    const wait = (durationMs: number) => {
      act(() => {
        vi.advanceTimersByTime(durationMs)
      })
    }
    fireEvent.pointerDown(button, { button: 0 })
    wait(1_900)
    fireEvent.pointerLeave(button) // the mouse slips off
    wait(5_000)
    expect(held).not.toHaveBeenCalled()
    fireEvent.keyDown(button, { key: ' ' })
    wait(1_000)
    fireEvent.keyDown(button, { key: ' ', repeat: true }) // a held key repeats: the time goes on
    wait(1_000)
    expect(held).toHaveBeenCalledTimes(1)
  })
})

describe('choices', () => {
  it('a switch has a name and its state, and can be locked', async () => {
    const change = vi.fn<(value: boolean) => void>()
    render(
      <>
        <Switch label="Alerts" description="By message" checked onChange={change} />
        <SwitchButton label="Limit: on" checked={false} disabled onChange={change} />
      </>,
    )
    await userEvent.click(screen.getByRole('switch', { name: 'Alerts' }))
    expect(change).toHaveBeenCalledWith(false)
    await userEvent.click(screen.getByRole('switch', { name: 'Limit: on' }))
    expect(change).toHaveBeenCalledTimes(1)
  })

  it('cards take one choice', async () => {
    const change = vi.fn<(value: string) => void>()
    const options = [
      { value: 'keep', label: 'Keep them' },
      { value: 'close', label: 'Close them' },
    ]
    render(<ChoiceCards label="Trades" options={options} value="keep" onChange={change} />)
    expect(screen.getByRole('radio', { name: 'Keep them' })).toBeChecked()
    await userEvent.click(screen.getByRole('radio', { name: 'Close them' }))
    expect(change).toHaveBeenCalledWith('close')
  })

  it('a search field gives the text, a field with a unit keeps its own name', async () => {
    const change = vi.fn<(text: string) => void>()
    render(
      <>
        <SearchField label="Find a name" value="" onChange={change} />
        <TextField label="Loss" unit="%" defaultValue="3" />
      </>,
    )
    await userEvent.type(screen.getByRole('searchbox', { name: 'Find a name' }), 'g')
    expect(change).toHaveBeenCalledWith('g')
    expect(screen.getByRole('textbox', { name: 'Loss' })).toHaveValue('3')
    expect(screen.getByText('%')).toHaveAttribute('aria-hidden', 'true')
  })
})

describe('messages', () => {
  it('a notice is read out and can have a button that helps', () => {
    render(
      <Notice tone="warn" action={<Button>Start again</Button>}>
        Trading is stopped.
      </Notice>,
    )
    expect(screen.getByRole('status')).toHaveTextContent('Trading is stopped.Start again')
    expect(screen.getByRole('status')).toHaveAttribute('data-tone', 'warn')
  })

  it('a dialog without a Cancel button has a cross', async () => {
    const cancel = vi.fn<() => void>()
    render(
      <Dialog title="Open a tab" closeButton onCancel={cancel}>
        <p>list</p>
      </Dialog>,
    )
    await userEvent.click(screen.getByRole('button', { name: 'Close' }))
    expect(cancel).toHaveBeenCalledTimes(1)
  })

  it('tells an address that is not there from any other error', () => {
    const { rerender } = render(
      <LoadError error={new ApiError(404, 'Not Found')} missing="This list needs" />,
    )
    expect(screen.getByRole('status')).toHaveTextContent('This list needs a newer backend.')
    rerender(<LoadError error={new ApiError(500, 'too slow')} missing="This list needs" />)
    expect(screen.getByRole('alert')).toHaveTextContent('too slow')
  })
})

describe('long lists and numbers', () => {
  it('a fact has its name, its value and more words for the mouse', () => {
    render(<FactList items={[{ label: 'Silver', value: 12, number: true, hint: 'since 2020' }]} />)
    expect(screen.getByText('Silver').nextElementSibling).toHaveTextContent('12')
    expect(screen.getByText('Silver').parentElement).toHaveAttribute('title', 'since 2020')
  })

  it('a meter stays between empty and full', () => {
    const { container, rerender } = render(<Meter share={1.4} />)
    const filled = () =>
      Number.parseFloat(container.querySelector<HTMLElement>('.bar > span')?.style.width ?? '')
    expect(filled()).toBe(100)
    rerender(<Meter share={-1} />)
    expect(filled()).toBe(0)
  })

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
