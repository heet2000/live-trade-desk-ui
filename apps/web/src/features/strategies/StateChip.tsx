import { Chip } from '@desk/ui-kit'
import { STATE_LABEL, STATE_TONE, type StrategyState } from '../../shared/registry'

/** A strategy's state: a dot and the word (colour is never the only cue). */
export function StateChip({ state }: { state: StrategyState }) {
  return (
    <Chip tone={STATE_TONE[state]} dot data-state={state}>
      {STATE_LABEL[state]}
    </Chip>
  )
}
