import { Icon } from '@desk/ui-kit'
import { remove, type DrawControl } from './drawControl'
import { COLOURS, useDrawings, type Colour, type Drawing } from './drawings'

const COLOUR: Record<Colour, string> = {
  info: 'Blue',
  pos: 'Green',
  neg: 'Red',
  act: 'Amber',
  text: 'Black or white',
}
const NONE: Drawing[] = []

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
        <div className="drawing-options" role="toolbar" aria-label="Chosen drawing">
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
            <Icon name="trash" size={16} />
          </button>
        </div>
      )}
      {typing && (
        <input
          key={`${typing.anchor.time} ${typing.anchor.price}`}
          className="drawing-text"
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
