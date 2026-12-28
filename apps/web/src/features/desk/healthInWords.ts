import { inWords } from '../../shared/words'
import type { HealthPart, PriceFeedToday } from './deskQueries'

/** The answer to "does the desk work?" in one sentence. */
export function healthInWords(
  parts: HealthPart[],
  feed: PriceFeedToday | null,
  clock: (iso: string) => string,
): { tone: 'positive' | 'warn' | 'negative'; title: string; text: string } {
  const bad = parts.filter((part) => part.status !== 'ok')
  const drops = feed?.drops ?? []
  const last = drops.at(-1)
  const dropped = `the price feed dropped ${drops.length === 1 ? 'once' : `${String(drops.length)} times`} today`
  const why = last
    ? `Each time, live prices were older than ${String(feed?.staleAfterS ?? 0)} s and the desk reconnected by itself. Last drop: ${clock(last)}.`
    : ''
  if (bad.length)
    return {
      tone: bad.some((part) => part.status === 'down') ? 'negative' : 'warn',
      title: `${String(bad.length)} of ${String(parts.length)} parts ${bad.length === 1 ? 'needs' : 'need'} a look`,
      text: `${inWords(bad.map((part) => part.name))}. ${last ? `Also, ${dropped}.` : 'Every other part works.'}`,
    }
  if (last)
    return { tone: 'warn', title: `All ${String(parts.length)} parts work, but ${dropped}`, text: why }
  return {
    tone: 'positive',
    title: `All ${String(parts.length)} parts work`,
    text: feed ? 'The price feed did not drop today.' : 'Nothing needs a look.',
  }
}
