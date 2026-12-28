import { useState, type ReactNode } from 'react'

import { Icon, menuAt, Menu, MenuItem, Segmented, type IconName, type MenuAt } from '@desk/ui-kit'
import type { ScreenSize } from '../../shared/useScreenSize'
import { TIMEFRAMES, type Timeframe } from './candles'
import { useChartView } from './chartView'
import { remove } from './drawControl'
import { EMOJI, useDrawings, type Drawing, type Mode } from './drawings'

const NONE: Drawing[] = []
/** On the bar itself; the rest is behind More. */
const FIRST: Record<'phone' | 'wide', Timeframe[]> = {
  phone: ['5m', '15m', '1h', '1d'],
  wide: ['1m', '5m', '15m', '1h', '4h', '1d'],
}
interface ToolButton {
  mode: Mode
  name: string
  icon: IconName
}
const TOOLS: ToolButton[] = [
  { mode: 'cursor', name: 'Cross', icon: 'cross' },
  { mode: 'trend', name: 'Trend line', icon: 'line' },
  { mode: 'level', name: 'Horizontal line', icon: 'levels' },
  { mode: 'brush', name: 'Brush', icon: 'pen' },
  { mode: 'measure', name: 'Measure', icon: 'ruler' },
]
const MORE_TOOLS: ToolButton[] = [
  { mode: 'arrow', name: 'Arrow', icon: 'arrow' },
  { mode: 'ray', name: 'Ray', icon: 'ray' },
  { mode: 'extended', name: 'Extended line', icon: 'extended' },
  { mode: 'vertical', name: 'Vertical line', icon: 'vline' },
  { mode: 'box', name: 'Rectangle', icon: 'box' },
  { mode: 'fib', name: 'Fib retracement', icon: 'fib' },
  { mode: 'pattern', name: 'XABCD pattern', icon: 'pattern' },
  { mode: 'long', name: 'Long position', icon: 'long' },
  { mode: 'short', name: 'Short position', icon: 'short' },
  { mode: 'text', name: 'Text', icon: 'type' },
  { mode: 'range', name: 'Range summary', icon: 'range' },
  { mode: 'zoom', name: 'Zoom in', icon: 'zoomin' },
]

/** A choice in a menu, with a tick when it is on. */
function Choice({
  name,
  icon,
  chosen,
  onChoose,
}: {
  name: string
  icon?: IconName
  chosen: boolean
  onChoose: () => void
}) {
  return (
    <button type="button" role="menuitemradio" aria-checked={chosen} onClick={onChoose}>
      {icon && <Icon name={icon} />}
      {name}
      {chosen && (
        <span className="menu-tick">
          <Icon name="check" size={14} />
        </span>
      )}
    </button>
  )
}

function ViewChoices({ onDone, resetView }: { onDone: () => void; resetView: () => void }) {
  const { style, set } = useChartView()
  return (
    <>
      <div className="menu-label">Chart</div>
      {(['candles', 'line'] as const).map((option) => (
        <Choice
          key={option}
          name={option === 'candles' ? 'Candles' : 'Line'}
          chosen={style === option}
          onChoose={() => {
            set({ style: option })
            onDone()
          }}
        />
      ))}
      <MenuItem
        onClick={() => {
          resetView()
          onDone()
        }}
      >
        Reset view
      </MenuItem>
    </>
  )
}

/** Over the chart: the time frame, the drawing tools, and the prices of a candle (the children). */
export function ChartToolbar({
  instrument,
  screen,
  resetView,
  zoomOut,
  children,
}: {
  instrument: { instrumentId: string; name: string }
  screen: ScreenSize
  resetView: () => void
  zoomOut: () => void
  children: ReactNode
}) {
  const { timeframe, set } = useChartView()
  const state = useDrawings()
  const items = state.items[instrument.instrumentId] ?? NONE
  const [menu, setMenu] = useState<{ kind: 'timeframes' | 'tools'; position: MenuAt } | null>(null)
  const close = () => {
    setMenu(null)
  }
  const phone = screen === 'phone'
  const first = FIRST[phone ? 'phone' : 'wide']
  const rest = TIMEFRAMES.filter((option) => !first.includes(option))
  const MORE = 'more'
  const pick = (mode: Mode) => {
    state.pick(state.mode === mode ? 'cursor' : mode)
  }
  const chosenTool = MORE_TOOLS.find((tool) => tool.mode === state.mode)

  return (
    <div className="chart-toolbar">
      <Segmented
        label="Time frame"
        value={first.includes(timeframe) ? timeframe : MORE}
        options={[
          ...first.map((option) => ({ value: option, label: option })),
          // a time frame out of the menu shows its own name here
          { value: MORE, label: first.includes(timeframe) ? 'More' : timeframe },
        ]}
        onChange={(option, element) => {
          if (option === MORE) setMenu({ kind: 'timeframes', position: menuAt(element, 200, 420) })
          else set({ timeframe: option as Timeframe })
        }}
      />
      {!phone && (
        <div className="chart-tools" role="toolbar" aria-label="Drawing tools">
          {TOOLS.map((tool) => (
            <button
              key={tool.mode}
              type="button"
              aria-label={tool.name}
              title={tool.name}
              aria-pressed={state.mode === tool.mode}
              onClick={() => {
                pick(tool.mode)
              }}
            >
              <Icon name={tool.icon} size={18} />
            </button>
          ))}
          <button
            type="button"
            aria-label={chosenTool ? `More tools, now ${chosenTool.name}` : 'More tools'}
            title="More tools"
            aria-haspopup="menu"
            aria-pressed={chosenTool !== undefined || state.mode === 'emoji'}
            onClick={(event) => {
              setMenu({ kind: 'tools', position: menuAt(event.currentTarget, 260, 720) })
            }}
          >
            <Icon name={chosenTool?.icon ?? 'dots'} size={18} />
          </button>
        </div>
      )}
      {screen === 'desktop' && children}
      {menu?.kind === 'timeframes' && (
        <Menu position={menu.position} label="More time frames" onClose={close}>
          {rest.map((option) => (
            <Choice
              key={option}
              name={option}
              chosen={timeframe === option}
              onChoose={() => {
                set({ timeframe: option })
                close()
              }}
            />
          ))}
          {phone && <ViewChoices onDone={close} resetView={resetView} />}
        </Menu>
      )}
      {menu?.kind === 'tools' && (
        <Menu position={menu.position} label="More tools" onClose={close}>
          {MORE_TOOLS.map((tool) => (
            <Choice
              key={tool.mode}
              name={tool.name}
              icon={tool.icon}
              chosen={state.mode === tool.mode}
              onChoose={() => {
                pick(tool.mode)
                close()
              }}
            />
          ))}
          {state.zoomed && (
            <MenuItem
              onClick={() => {
                zoomOut()
                close()
              }}
            >
              <Icon name="zoomout" />
              Zoom out
            </MenuItem>
          )}
          <div className="menu-label">Emoji</div>
          <div className="emoji-choices">
            {EMOJI.map((emoji) => (
              <button
                key={emoji}
                type="button"
                role="menuitemradio"
                aria-checked={state.mode === 'emoji' && state.emoji === emoji}
                onClick={() => {
                  state.option({ emoji })
                  state.pick('emoji')
                  close()
                }}
              >
                {emoji}
              </button>
            ))}
          </div>
          <div className="menu-label">Drawings</div>
          <Choice
            name="Magnet: points jump to the candle"
            icon="magnet"
            chosen={state.magnet}
            onChoose={() => {
              state.option({ magnet: !state.magnet })
              close()
            }}
          />
          <Choice
            name="Stay in drawing mode"
            icon="penlock"
            chosen={state.stay}
            onChoose={() => {
              state.option({ stay: !state.stay })
              close()
            }}
          />
          <Choice
            name="Lock all drawings"
            icon="lock"
            chosen={state.locked}
            onChoose={() => {
              state.option({ locked: !state.locked })
              useDrawings.setState({ selected: null })
              close()
            }}
          />
          <Choice
            name="Hide all drawings"
            icon="eye"
            chosen={state.hidden}
            onChoose={() => {
              useDrawings.setState({ hidden: !state.hidden, selected: null })
              close()
            }}
          />
          {items.length > 0 && !state.locked && (
            <MenuItem
              danger
              onClick={() => {
                remove(instrument.instrumentId, instrument.name, items)
                close()
              }}
            >
              <Icon name="trash" />
              Remove all drawings ({items.length})
            </MenuItem>
          )}
          <ViewChoices onDone={close} resetView={resetView} />
        </Menu>
      )}
    </div>
  )
}
