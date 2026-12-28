import { useEffect } from 'react'

import { Button, Icon, IconButton } from '@desk/ui-kit'
import { useToast } from './toastStore'

export function ToastView() {
  const toast = useToast((state) => state.toast)
  const dismiss = useToast((state) => state.dismiss)
  useEffect(() => {
    if (!toast?.durationMs) return
    const id = setTimeout(dismiss, toast.durationMs)
    return () => {
      clearTimeout(id)
    }
  }, [toast, dismiss])
  return (
    <>
      <div className="screen-reader-only" role="status" aria-live="polite">
        {toast?.text ?? ''}
      </div>
      {toast && (
        <div className="live-toast" key={toast.id}>
          <span className={toast.tone}>
            <Icon name={toast.icon} size={18} />
          </span>
          <span className="grow">{toast.text}</span>
          {toast.action && (
            <Button
              onClick={() => {
                const run = toast.action?.run
                dismiss()
                run?.()
              }}
            >
              {toast.action.label}
            </Button>
          )}
          <IconButton label="Dismiss" icon="x" size={14} onClick={dismiss} />
        </div>
      )}
    </>
  )
}
