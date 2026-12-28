import { shortDay } from '../../shared/days'
import { inWords } from '../../shared/words'
import type { FyersDataset } from './fyersQueries'

/** One sentence when every file ends on the same day, otherwise the files that end first. */
export function newestInWords(files: FyersDataset[]): string {
  const days = files.map((file) => file.last?.slice(0, 10) ?? '')
  const [oldest = ''] = [...days].sort()
  if (!files.length || days.every((day) => !day)) return 'No price history is downloaded yet.'
  if (days.every((day) => day === oldest))
    return `The newest saved candle of every index and commodity is from ${shortDay(oldest)}.`
  const late = inWords(files.filter((_, index) => days[index] === oldest).map((file) => file.name))
  return oldest
    ? `Furthest behind: ${late}, with a newest candle from ${shortDay(oldest)}.`
    : `Not downloaded yet: ${late}.`
}
