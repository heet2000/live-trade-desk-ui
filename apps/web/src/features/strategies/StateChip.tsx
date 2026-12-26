import { STATE_COLOR, STATE_LABEL, type LifecycleState } from '../../shared/registry'

/** A strategy's lifecycle state: a dot and the word (colour is never the only cue). */
export function StateChip({ state }: { state: LifecycleState }) {
  const color = STATE_COLOR[state]
  return (
    <span className="chip" style={{ color }} data-state={state}>
      <span style={{ width: 7, height: 7, borderRadius: '50%', background: color }} aria-hidden="true" />
      {STATE_LABEL[state]}
    </span>
  )
}
