/**
 * The rules of a strategy, as the backend sends them (RegistryDetail.spec), turned into labelled lines.
 * Nothing is computed or filled in: every value shown is a value of the spec, so new fields the backend
 * adds show up without a frontend change.
 */

export interface RuleRow {
  label: string
  value: string
}
export interface RuleSection {
  title: string
  rows: RuleRow[]
}

/** "maxTradesPerDay" -> "Max trades per day", "bufferTicks" -> "Buffer ticks". */
export function words(key: string): string {
  const s = key
    .replace(/_/g, ' ')
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .toLowerCase()
    .trim()
  return s.charAt(0).toUpperCase() + s.slice(1)
}

function text(v: unknown): string {
  if (v === null || v === undefined || v === '') return '–'
  if (typeof v === 'boolean') return v ? 'yes' : 'no'
  if (Array.isArray(v)) return v.length ? v.map(text).join(', ') : '–'
  if (typeof v === 'object')
    return Object.entries(v as Record<string, unknown>)
      .map(([k, x]) => `${words(k)} ${text(x)}`)
      .join(' · ')
  return typeof v === 'number' || typeof v === 'string' ? String(v) : JSON.stringify(v)
}

/** One row per field of an object; nested objects become one line each. */
function rowsOf(obj: unknown): RuleRow[] {
  if (!obj || typeof obj !== 'object') return []
  return Object.entries(obj as Record<string, unknown>)
    .filter(([, v]) => v !== undefined)
    .map(([k, v]) => ({ label: words(k), value: text(v) }))
}

/** One row per item of a list: its id (or its place) as the label, the rest as the value. */
function rowsOfList(list: unknown, name: string): RuleRow[] {
  if (!Array.isArray(list)) return []
  return list.map((item, n) => {
    const { id, ...rest } = (item ?? {}) as Record<string, unknown>
    return { label: typeof id === 'string' && id ? id : `${name} ${String(n + 1)}`, value: text(rest) }
  })
}

const SECTIONS: [key: string, title: string, list?: string][] = [
  ['sessions', 'Sessions', 'Session'],
  ['indicators', 'Indicators', 'Indicator'],
  ['entries', 'Entry rules', 'Entry'],
  ['exits', 'Exits'],
  ['sizing', 'Position size'],
  ['limits', 'Limits'],
  ['execution', 'Execution'],
  ['code', 'Code'],
]

export function ruleSections(spec: unknown): RuleSection[] {
  if (!spec || typeof spec !== 'object') return []
  const s = spec as Record<string, unknown>
  const out: RuleSection[] = [
    {
      title: 'Basics',
      rows: [
        { label: 'Instruments', value: text(s.instruments) },
        { label: 'Timeframe', value: text(s.timeframe) },
        { label: 'Spec version', value: text(s.version) },
      ],
    },
  ]
  for (const [key, title, list] of SECTIONS) {
    const rows = list ? rowsOfList(s[key], list) : rowsOf(s[key])
    if (rows.length) out.push({ title, rows })
  }
  return out
}
