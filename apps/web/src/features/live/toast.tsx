import { useEffect } from 'react'

import { Ico } from '@desk/ui-kit'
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
            <Ico name={toast.icon} size={18} />
          </span>
          <span style={{ flex: 1 }}>{toast.text}</span>
          {toast.action && (
            <button
              type="button"
              className="button-secondary"
              onClick={() => {
                const run = toast.action?.run
                dismiss()
                run?.()
              }}
            >
              {toast.action.label}
            </button>
          )}
          <button
            type="button"
            className="live-icon-button"
            aria-label="Dismiss"
            onClick={dismiss}
            style={{ border: 0, background: 'none' }}
          >
            <Ico name="x" size={14} />
          </button>
        </div>
      )}
    </>
  )
}
