import { useId, type ComponentProps, type ReactNode } from 'react'

import { Icon } from './icons'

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
  unit,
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
  /** Beside the label, for example "Forgot password?" or a switch. */
  action?: ReactNode
  /** In the field at the right, for example "%". */
  unit?: string
}) {
  const ownId = useId()
  const fieldId = id ?? ownId
  const input = (
    <input
      id={fieldId}
      className={`input${mono ? ' mono' : ''}`}
      aria-invalid={invalid || undefined}
      aria-describedby={note === undefined ? undefined : `${fieldId}-note`}
      {...rest}
    />
  )
  return (
    <div className="field">
      <div className="field-head">
        <label className="field-label" htmlFor={fieldId}>
          {label}
        </label>
        {action}
      </div>
      {unit === undefined ? (
        input
      ) : (
        <div className="unit-input">
          {input}
          <span aria-hidden="true">{unit}</span>
        </div>
      )}
      {note !== undefined && (
        <p id={`${fieldId}-note`} className={`field-note ${noteTone}`}>
          {note}
        </p>
      )}
    </div>
  )
}

/** Finds something in a list while you type. */
export function SearchField({
  label,
  value,
  onChange,
}: {
  label: string
  value: string
  onChange: (text: string) => void
}) {
  return (
    <div className="search-field">
      <Icon name="search" />
      <input
        className="input"
        type="search"
        autoComplete="off"
        placeholder={label}
        aria-label={label}
        value={value}
        onChange={(event) => {
          onChange(event.target.value)
        }}
      />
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

/** One choice out of a few, each on a card of its own. */
export function ChoiceCards<Value extends string>({
  label,
  options,
  value,
  onChange,
}: {
  label: string
  options: { value: Value; label: string }[]
  value: Value
  onChange: (value: Value) => void
}) {
  const name = useId()
  return (
    <div className="stack" role="radiogroup" aria-label={label} style={{ gap: 'var(--gap-small)' }}>
      {options.map((option) => (
        <label key={option.value} className="choice-card">
          <input
            type="radio"
            name={name}
            checked={option.value === value}
            onChange={() => {
              onChange(option.value)
            }}
          />
          <span>{option.label}</span>
        </label>
      ))}
    </div>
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
