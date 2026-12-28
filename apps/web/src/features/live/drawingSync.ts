import { api, ApiError, type components } from '@desk/api-client'

import { followOtherTabs, isDrawing, savedDrawings, useDrawings, type Drawing } from './drawings'
import { useToast } from '../../shared/toastStore'

type Schemas = components['schemas']
type AccountDrawing = Schemas['ChartDrawing']
type AccountDrawings = Schemas['InstrumentDrawings']

/** The account's drawings of one instrument, as this browser last saw them. A difference between them and the ones
 * on the chart was made here. */
interface Seen {
  user: string
  version: number
  items: AccountDrawing[]
}

/* Not below the drawings' own prefix (drawings.ts), which holds drawings only. */
const PREFIX = 'desk.live.drawingsSaved.'
/** Drawing goes in bursts: save when it is quiet for a moment. */
const QUIET_MS = 1_000
/** After a failed try. */
const RETRY_MS = 30_000
/** Another device can save at the same moment: read, merge and save again, but not for ever. */
const TRIES = 3

/** The content of a drawing: two with the same one need no saving. */
const content = ({ tool, points, colour, text }: AccountDrawing) =>
  JSON.stringify([tool, points.map(({ time, price }) => [time, price]), colour, text ?? null])

const byId = (items: AccountDrawing[]) => new Map(items.map((drawing) => [drawing.id, content(drawing)]))

function sameDrawings(first: AccountDrawing[], second: AccountDrawing[]): boolean {
  const contents = byId(second)
  return (
    first.length === second.length && first.every((drawing) => contents.get(drawing.id) === content(drawing))
  )
}

/** Both sides' work since `seen`: what one side added, changed or removed, the other side gets. When both changed the
 * same drawing, this browser's one stays; a drawing changed on one side and removed on the other stays too. */
export function merge<Item extends AccountDrawing>(
  seen: AccountDrawing[],
  mine: Item[],
  theirs: Item[],
): Item[] {
  const before = byId(seen)
  const here = new Map(mine.map((drawing) => [drawing.id, drawing]))
  const there = new Set(theirs.map((drawing) => drawing.id))
  const changed = (drawing: Item) => before.get(drawing.id) !== content(drawing)
  return [
    ...theirs.flatMap((drawing) => {
      const own = here.get(drawing.id)
      if (!own) return changed(drawing) ? [drawing] : [] // not here: new there, or removed here
      return changed(own) ? [own] : [drawing]
    }),
    ...mine.filter((drawing) => !there.has(drawing.id) && changed(drawing)),
  ]
}

/** What could not go into the storage of this browser (full or off). */
const unsaved = new Map<string, Seen>()

function seenOf(instrumentId: string): Seen | null {
  const held = unsaved.get(instrumentId)
  if (held) return held
  try {
    const saved = JSON.parse(localStorage.getItem(PREFIX + instrumentId) ?? 'null') as Partial<Seen> | null
    if (!saved || typeof saved.user !== 'string' || !Number.isInteger(saved.version)) return null
    if (
      !Array.isArray(saved.items) ||
      !saved.items.every((item) => Array.isArray((item as Partial<AccountDrawing> | null)?.points))
    )
      return null
    return saved as Seen
  } catch {
    return null
  }
}

function remember(instrumentId: string, seen: Seen) {
  try {
    localStorage.setItem(PREFIX + instrumentId, JSON.stringify(seen))
    unsaved.delete(instrumentId)
  } catch {
    unsaved.set(instrumentId, seen)
  }
}

/** The storage and not the store: another tab may have drawn, and its message can still be on the way. */
function drawnHere(instrumentId: string): Drawing[] {
  const { kept, items } = useDrawings.getState()
  return (kept ? savedDrawings() : items)[instrumentId] ?? []
}

/** Merge the account's drawings of one instrument into this browser. Answers what the account has to save, or null. */
function bringTogether(
  user: string,
  instrumentId: string,
  account: AccountDrawings | undefined,
): Schemas['DrawingsIn'] | null {
  const { version, items }: Schemas['DrawingsIn'] = account ?? { version: 0, items: [] }
  // first the account's copy, then the drawings: another tab writes them the other way round
  const seen = seenOf(instrumentId)
  const drawn = drawnHere(instrumentId)
  const theirs = items.filter(isDrawing)
  let mine = drawn
  let before = seen?.items ?? []
  if (seen && seen.user !== user) {
    // somebody else was signed in: what is safe in their account leaves, the rest must not get lost
    mine = merge(before, mine, [])
    before = []
  } else if (seen && version < seen.version) before = [] // an older database came back: remove nothing because of it
  const together = merge(before, mine, theirs)
  const onChart = useDrawings.getState().items[instrumentId] ?? []
  if (!sameDrawings(together, drawn) || !sameDrawings(together, onChart))
    useDrawings.getState().put(instrumentId, together)
  remember(instrumentId, { user, version, items })
  if (sameDrawings(together, theirs)) return null
  // drawings of a newer version of the app, which this one cannot show, stay in the account
  return { version, items: [...items.filter((drawing) => !isDrawing(drawing)), ...together] }
}

/** Refused because of what was sent, or unknown there: the same request can never work. */
const isRefused = (error: unknown) =>
  error instanceof ApiError &&
  error.status >= 400 &&
  error.status < 500 &&
  ![401, 408, 409, 429].includes(error.status)

/** Keeps the drawings of this browser and of the account the same, for as long as the user is signed in. The browser's
 * copy is the one on the chart, so drawing never waits for the network. */
export function syncDrawings(user: string): () => void {
  let timer: ReturnType<typeof setTimeout> | undefined
  let stopped = false
  let running = false
  let merging = false
  let told = false

  const plan = (delay: number) => {
    clearTimeout(timer)
    if (!stopped) timer = setTimeout(() => void sync(), delay)
  }

  /** One pass over every instrument. True: another device saved in between, so do it again. */
  const pass = async (): Promise<boolean> => {
    const rows = await api<AccountDrawings[]>('/api/v1/drawings')
    const accounts = new Map(rows.map((row) => [row.instrumentId, row]))
    let changedThere = false
    for (const instrumentId of new Set([...accounts.keys(), ...Object.keys(useDrawings.getState().items)])) {
      if (stopped) return false
      merging = true
      const body = bringTogether(user, instrumentId, accounts.get(instrumentId))
      merging = false
      if (!body) continue
      try {
        const path = `/api/v1/drawings/${encodeURIComponent(instrumentId)}`
        const saved = await api<AccountDrawings>(path, { method: 'PUT', json: body })
        remember(instrumentId, { user, version: saved.version, items: saved.items })
      } catch (error) {
        if (error instanceof ApiError && error.status === 409) changedThere = true
        else if (!isRefused(error)) throw error
        else if (!told && (error as ApiError).status !== 404) {
          told = true
          useToast.getState().tell({
            icon: 'warn',
            tone: 'negative',
            text: 'Your account cannot take these drawings, there may be too many. They stay in this browser.',
          })
        }
      }
    }
    return changedThere
  }

  const sync = async () => {
    if (running) {
      plan(QUIET_MS) // the one under way may have read this instrument already
      return
    }
    running = true
    try {
      let tries = 0
      while ((await pass()) && !stopped) {
        if (++tries < TRIES) continue
        plan(RETRY_MS)
        break
      }
    } catch (error) {
      // 404: a backend without this API; the drawings stay in this browser, as before
      if (!isRefused(error)) plan(RETRY_MS)
    } finally {
      merging = false
      running = false
    }
  }

  const unfollow = followOtherTabs()
  const unsubscribe = useDrawings.subscribe((state, before) => {
    // a hidden tab only follows: the tab that drew saves
    if (state.items !== before.items && !merging && !document.hidden) plan(QUIET_MS)
  })
  const onVisible = () => {
    if (!document.hidden) plan(0)
  }
  document.addEventListener('visibilitychange', onVisible)
  window.addEventListener('online', onVisible)
  plan(0)

  return () => {
    stopped = true
    clearTimeout(timer)
    unfollow()
    unsubscribe()
    document.removeEventListener('visibilitychange', onVisible)
    window.removeEventListener('online', onVisible)
  }
}
