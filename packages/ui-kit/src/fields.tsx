import { useId, type ComponentProps, type ReactNode } from 'react'

/** A label over a control that is not one input, for example <Segmented>. */
export function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="field">
      <span className="field-label">{label}</span>
      {children}
    </div>
  )
}

/** An input with its label, and what is right or wrong with the text under it. */
export function TextField({
  label,
  note,
  noteTone = '',
  invalid = false,
  mono = false,
  action,
  id,
  ...rest
}: ComponentProps<'input'> & {
  label: string
  note?: string
  /** "positive" or "negative". */
  noteTone?: string
  invalid?: boolean
  /** Ids, codes and prices. */
  mono?: boolean
  /** Beside the label, for example "Forgot password?". */
  action?: ReactNode
}) {
  const ownId = useId()
  const fieldId = id ?? ownId
  return (
    <div className="field">
      <div className="field-head">
        <label className="field-label" htmlFor={fieldId}>
          {label}
        </label>
        {action}
      </div>
      <input
        id={fieldId}
        className={`input${mono ? ' mono' : ''}`}
        aria-invalid={invalid || undefined}
        aria-describedby={note === undefined ? undefined : `${fieldId}-note`}
        {...rest}
      />
      {note !== undefined && (
        <p id={`${fieldId}-note`} className={`field-note ${noteTone}`}>
          {note}
        </p>
      )}
    </div>
  )
}

/** One choice out of a list. The children are <option>. */
export function SelectField({ label, children, ...rest }: ComponentProps<'select'> & { label: string }) {
  return (
    <label className="field">
      <span className="field-label">{label}</span>
      <select className="input" {...rest}>
        {children}
      </select>
    </label>
  )
}

/** Yes or no, with its text beside it. */
export function Checkbox({
  children,
  onChange,
  ...rest
}: Omit<ComponentProps<'input'>, 'onChange'> & { onChange: (checked: boolean) => void }) {
  return (
    <label className="checkbox">
      <input
        type="checkbox"
        {...rest}
        onChange={(event) => {
          onChange(event.target.checked)
        }}
      />
      <span>{children}</span>
    </label>
  )
}
