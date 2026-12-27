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
  inst,
  zoomOut,
}: {
  inst: { instrumentId: string; name: string }
  zoomOut: () => void
}) {
  const s = useDrawings()
  const items = s.items[inst.instrumentId] ?? NONE
  const [menu, setMenu] = useState<{ group: Group; x: number; y: number } | null>(null)
  const close = () => {
    setMenu(null)
  }

  const button = (name: string, icon: IconName, on: boolean, click: () => void, disabled = false) => (
    <button
      type="button"
      aria-label={name}
      title={name}
      aria-pressed={on}
      disabled={disabled}
      onClick={click}
    >
      <Ico name={icon} size={19} />
    </button>
  )
  const tool = (mode: Mode, name: string, icon: IconName) =>
    button(name, icon, s.mode === mode, () => {
      s.pick(s.mode === mode ? 'cursor' : mode)
    })
  const more = (group: Group, name: string) => (
    <button
      type="button"
      className="more"
      aria-label={name}
      title={name}
      aria-haspopup="menu"
      aria-expanded={menu?.group === group}
      onClick={(e) => {
        const r = e.currentTarget.getBoundingClientRect()
        const height = { line: 268, position: 88, emoji: 176 }[group]
        const x = Math.max(8, Math.min(r.right + 6, window.innerWidth - 216))
        setMenu({ group, x, y: Math.max(8, Math.min(r.top, window.innerHeight - height - 8)) })
      }}
    >
      <Ico name="right" size={10} />
    </button>
  )
  const choice = (name: string, on: boolean, click: () => void, icon?: IconName) => (
    <button
      key={name}
      type="button"
      role="menuitemradio"
      aria-checked={on}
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
    <div className="lv-draw" role="toolbar" aria-label="Drawing tools">
      {tool('cursor', 'Cross', 'cross')}
      <span className="pair">
        {tool(s.line, LINE[s.line].name, LINE[s.line].icon)}
        {more('line', 'More lines')}
      </span>
      {tool('fib', 'Fib retracement', 'fib')}
      {tool('pattern', 'XABCD pattern', 'pattern')}
      <span className="pair">
        {tool(s.position, s.position === 'long' ? 'Long position' : 'Short position', s.position)}
        {more('position', 'Long or short')}
      </span>
      {tool('brush', 'Brush', 'brush')}
      {tool('text', 'Text', 'type')}
      <span className="pair">
        {tool('emoji', `Emoji ${s.emoji}`, 'smile')}
        {more('emoji', 'More emoji')}
      </span>
      <hr />
      {tool('range', 'Range summary', 'range')}
      {tool('measure', 'Measure', 'ruler')}
      {tool('zoom', 'Zoom in', 'zoomin')}
      {s.zoomed && button('Zoom out', 'zoomout', false, zoomOut)}
      <hr />
      {button('Magnet: points jump to the candle', 'magnet', s.magnet, () => {
        s.option({ magnet: !s.magnet })
      })}
      {button('Stay in drawing mode', 'penlock', s.stay, () => {
        s.option({ stay: !s.stay })
      })}
      {button('Lock all drawings', s.locked ? 'lock' : 'unlock', s.locked, () => {
        s.option({ locked: !s.locked })
        useDrawings.setState({ selected: null })
      })}
      {button('Hide all drawings', s.hidden ? 'eye' : 'look', s.hidden, () => {
        useDrawings.setState({ hidden: !s.hidden, selected: null })
      })}
      <hr />
      <button
        type="button"
        aria-label={`Remove all drawings (${items.length})`}
        title={s.locked ? 'Drawings are locked' : `Remove all drawings (${items.length})`}
        disabled={!items.length || s.locked}
        onClick={() => {
          remove(inst.instrumentId, inst.name, items)
        }}
      >
        <Ico name="trash" size={19} />
      </button>
      {menu && (
        <Menu
          at={menu}
          label={{ line: 'Lines', position: 'Position', emoji: 'Emoji' }[menu.group]}
          onClose={close}
        >
          {menu.group === 'line' &&
            LINES.map((x) =>
              choice(
                LINE[x].name,
                s.line === x,
                () => {
                  s.option({ line: x })
                  s.pick(x)
                },
                LINE[x].icon,
              ),
            )}
          {menu.group === 'position' &&
            (['long', 'short'] as const).map((x) =>
              choice(
                x === 'long' ? 'Long position' : 'Short position',
                s.position === x,
                () => {
                  s.option({ position: x })
                  s.pick(x)
                },
                x,
              ),
            )}
          {menu.group === 'emoji' && (
            <div className="emoji">
              {EMOJI.map((x) =>
                choice(x, s.emoji === x, () => {
                  s.option({ emoji: x })
                  s.pick('emoji')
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
  inst,
  control,
}: {
  inst: { instrumentId: string; name: string }
  control: () => DrawControl | null
}) {
  const s = useDrawings()
  const items = s.items[inst.instrumentId] ?? NONE
  const d = s.hidden ? undefined : items.find((x) => x.id === s.selected)
  const { typing } = s
  return (
    <>
      {d && !typing && (
        <div className="lv-dsel" role="toolbar" aria-label="Chosen drawing">
          {d.tool !== 'long' &&
            d.tool !== 'short' &&
            d.tool !== 'emoji' &&
            COLOURS.map((c) => (
              <button
                key={c}
                type="button"
                className="dot"
                data-colour={c}
                aria-label={COLOUR[c]}
                title={COLOUR[c]}
                aria-pressed={d.colour === c}
                onClick={() => {
                  s.option({ colour: c })
                  s.put(
                    inst.instrumentId,
                    items.map((x) => (x.id === d.id ? { ...x, colour: c } : x)),
                  )
                }}
              />
            ))}
          {d.tool === 'text' && (
            <button
              type="button"
              onClick={() => {
                control()?.retype(d)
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
              remove(inst.instrumentId, inst.name, [d])
            }}
          >
            <Ico name="trash" size={16} />
          </button>
        </div>
      )}
      {typing && (
        <input
          key={`${typing.at.t} ${typing.at.p}`}
          className="lv-dtext"
          aria-label="Text on the chart"
          placeholder="Type, then Enter"
          autoFocus
          maxLength={120}
          defaultValue={typing.text}
          style={{ left: `min(${typing.x}px, 100% - 260px)`, top: typing.y }}
          onBlur={(e) => {
            control()?.typed(e.currentTarget.value)
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter') e.currentTarget.blur()
            else if (e.key === 'Escape') {
              e.currentTarget.value = typing.text
              e.currentTarget.blur()
            }
          }}
        />
      )}
    </>
  )
}
