import { useState } from 'react'

import { Ico, type IconName } from '@desk/ui-kit'
import { remove, type DrawControl } from './drawControl'
import {
  COLOURS,
  EMOJI,
  LINES,
  useDrawings,
  type Colour,
  type Drawing,
  type LineTool,
  type Mode,
} from './drawings'
import { Menu } from './Menu'

const LINE: Record<LineTool, { name: string; icon: IconName }> = {
  trend: { name: 'Trend line', icon: 'trend' },
  arrow: { name: 'Arrow', icon: 'arrow' },
  ray: { name: 'Ray', icon: 'ray' },
  extended: { name: 'Extended line', icon: 'extended' },
  level: { name: 'Horizontal line', icon: 'hline' },
  vertical: { name: 'Vertical line', icon: 'vline' },
  box: { name: 'Rectangle', icon: 'box' },
}
const COLOUR: Record<Colour, string> = {
  info: 'Blue',
  pos: 'Green',
  neg: 'Red',
  act: 'Amber',
  text: 'Black or white',
}
const NONE: Drawing[] = []

type Group = 'line' | 'position' | 'emoji'

/** The bar at the left of the chart: drawing tools, their options, and remove. */
export function DrawTools({
  instrument,
  zoomOut,
}: {
  instrument: { instrumentId: string; name: string }
  zoomOut: () => void
}) {
  const state = useDrawings()
  const items = state.items[instrument.instrumentId] ?? NONE
  const [menu, setMenu] = useState<{ group: Group; x: number; y: number } | null>(null)
  const close = () => {
    setMenu(null)
  }

  const button = (name: string, icon: IconName, pressed: boolean, click: () => void, disabled = false) => (
    <button
      type="button"
      aria-label={name}
      title={name}
      aria-pressed={pressed}
      disabled={disabled}
      onClick={click}
    >
      <Ico name={icon} size={19} />
    </button>
  )
  const tool = (mode: Mode, name: string, icon: IconName) =>
    button(name, icon, state.mode === mode, () => {
      state.pick(state.mode === mode ? 'cursor' : mode)
    })
  const more = (group: Group, name: string) => (
    <button
      type="button"
      className="more"
      aria-label={name}
      title={name}
      aria-haspopup="menu"
      aria-expanded={menu?.group === group}
      onClick={(event) => {
        const rect = event.currentTarget.getBoundingClientRect()
        const height = { line: 268, position: 88, emoji: 176 }[group]
        const x = Math.max(8, Math.min(rect.right + 6, window.innerWidth - 216))
        setMenu({ group, x, y: Math.max(8, Math.min(rect.top, window.innerHeight - height - 8)) })
      }}
    >
      <Ico name="right" size={10} />
    </button>
  )
  const choice = (name: string, pressed: boolean, click: () => void, icon?: IconName) => (
    <button
      key={name}
      type="button"
      role="menuitemradio"
      aria-checked={pressed}
      aria-label={name}
      onClick={() => {
        click()
        close()
      }}
    >
      {icon ? <Ico name={icon} size={18} /> : null}
      <span>{name}</span>
    </button>
  )

  return (
    <div className="live-drawing-tools" role="toolbar" aria-label="Drawing tools">
      {tool('cursor', 'Cross', 'cross')}
      <span className="pair">
        {tool(state.line, LINE[state.line].name, LINE[state.line].icon)}
        {more('line', 'More lines')}
      </span>
      {tool('fib', 'Fib retracement', 'fib')}
      {tool('pattern', 'XABCD pattern', 'pattern')}
      <span className="pair">
        {tool(state.position, state.position === 'long' ? 'Long position' : 'Short position', state.position)}
        {more('position', 'Long or short')}
      </span>
      {tool('brush', 'Brush', 'brush')}
      {tool('text', 'Text', 'type')}
      <span className="pair">
        {tool('emoji', `Emoji ${state.emoji}`, 'smile')}
        {more('emoji', 'More emoji')}
      </span>
      <hr />
      {tool('range', 'Range summary', 'range')}
      {tool('measure', 'Measure', 'ruler')}
      {tool('zoom', 'Zoom in', 'zoomin')}
      {state.zoomed && button('Zoom out', 'zoomout', false, zoomOut)}
      <hr />
      {button('Magnet: points jump to the candle', 'magnet', state.magnet, () => {
        state.option({ magnet: !state.magnet })
      })}
      {button('Stay in drawing mode', 'penlock', state.stay, () => {
        state.option({ stay: !state.stay })
      })}
      {button('Lock all drawings', state.locked ? 'lock' : 'unlock', state.locked, () => {
        state.option({ locked: !state.locked })
        useDrawings.setState({ selected: null })
      })}
      {button('Hide all drawings', state.hidden ? 'eye' : 'look', state.hidden, () => {
        useDrawings.setState({ hidden: !state.hidden, selected: null })
      })}
      <hr />
      <button
        type="button"
        aria-label={`Remove all drawings (${items.length})`}
        title={state.locked ? 'Drawings are locked' : `Remove all drawings (${items.length})`}
        disabled={!items.length || state.locked}
        onClick={() => {
          remove(instrument.instrumentId, instrument.name, items)
        }}
      >
        <Ico name="trash" size={19} />
      </button>
      {menu && (
        <Menu
          position={menu}
          label={{ line: 'Lines', position: 'Position', emoji: 'Emoji' }[menu.group]}
          onClose={close}
        >
          {menu.group === 'line' &&
            LINES.map((lineTool) =>
              choice(
                LINE[lineTool].name,
                state.line === lineTool,
                () => {
                  state.option({ line: lineTool })
                  state.pick(lineTool)
                },
                LINE[lineTool].icon,
              ),
            )}
          {menu.group === 'position' &&
            (['long', 'short'] as const).map((positionTool) =>
              choice(
                positionTool === 'long' ? 'Long position' : 'Short position',
                state.position === positionTool,
                () => {
                  state.option({ position: positionTool })
                  state.pick(positionTool)
                },
                positionTool,
              ),
            )}
          {menu.group === 'emoji' && (
            <div className="emoji">
              {EMOJI.map((emoji) =>
                choice(emoji, state.emoji === emoji, () => {
                  state.option({ emoji })
                  state.pick('emoji')
                }),
              )}
            </div>
          )}
        </Menu>
      )}
    </div>
  )
}

/** Over the chart: the colours and Remove of the chosen drawing, and the text being typed. */
export function DrawOver({
  instrument,
  control,
}: {
  instrument: { instrumentId: string; name: string }
  control: () => DrawControl | null
}) {
  const state = useDrawings()
  const items = state.items[instrument.instrumentId] ?? NONE
  const drawing = state.hidden ? undefined : items.find((item) => item.id === state.selected)
  const { typing } = state
  return (
    <>
      {drawing && !typing && (
        <div className="live-drawing-options" role="toolbar" aria-label="Chosen drawing">
          {drawing.tool !== 'long' &&
            drawing.tool !== 'short' &&
            drawing.tool !== 'emoji' &&
            COLOURS.map((colour) => (
              <button
                key={colour}
                type="button"
                className="dot"
                data-colour={colour}
                aria-label={COLOUR[colour]}
                title={COLOUR[colour]}
                aria-pressed={drawing.colour === colour}
                onClick={() => {
                  state.option({ colour })
                  state.put(
                    instrument.instrumentId,
                    items.map((item) => (item.id === drawing.id ? { ...item, colour } : item)),
                  )
                }}
              />
            ))}
          {drawing.tool === 'text' && (
            <button
              type="button"
              onClick={() => {
                control()?.retype(drawing)
              }}
            >
              Edit text
            </button>
          )}
          <button
            type="button"
            aria-label="Remove drawing"
            title="Remove drawing (Delete)"
            onClick={() => {
              remove(instrument.instrumentId, instrument.name, [drawing])
            }}
          >
            <Ico name="trash" size={16} />
          </button>
        </div>
      )}
      {typing && (
        <input
          key={`${typing.anchor.time} ${typing.anchor.price}`}
          className="live-drawing-text"
          aria-label="Text on the chart"
          placeholder="Type, then Enter"
          autoFocus
          maxLength={120}
          defaultValue={typing.text}
          style={{ left: `min(${typing.x}px, 100% - 260px)`, top: typing.y }}
          onBlur={(event) => {
            control()?.typed(event.currentTarget.value)
          }}
          onKeyDown={(event) => {
            if (event.key === 'Enter') event.currentTarget.blur()
            else if (event.key === 'Escape') {
              event.currentTarget.value = typing.text
              event.currentTarget.blur()
            }
          }}
        />
      )}
    </>
  )
}
