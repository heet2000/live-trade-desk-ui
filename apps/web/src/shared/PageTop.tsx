import type { ReactNode } from 'react'

import { Chip } from '@desk/ui-kit'
import { KillSwitchButton } from './KillSwitch'

/** At the right of every page: the money is paper money, and the button that stops all trading. */
export function DeskControls() {
  return (
    <div className="desk-controls">
      <Chip tone="info">Paper</Chip>
      <KillSwitchButton />
    </div>
  )
}

/** The top of every page but Live, which has its tabs there. */
export function PageTop({
  title,
  subtitle,
  actions,
}: {
  title: string
  subtitle?: ReactNode
  actions?: ReactNode
}) {
  return (
    <header className="page-header">
      <div className="page-names">
        <h1 className="page-title">{title}</h1>
        {subtitle && <p className="muted">{subtitle}</p>}
      </div>
      {actions && <div className="page-actions">{actions}</div>}
      <DeskControls />
    </header>
  )
}
