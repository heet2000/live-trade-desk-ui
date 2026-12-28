import { create } from 'zustand'

import type { IconName } from '@desk/ui-kit'

export interface Toast {
  id: number
  icon: IconName
  tone: 'positive' | 'negative' | 'dimmed'
  text: string
  action?: { label: string; run: () => void }
  /** 0: stays until dismissed. */
  durationMs: number
}

interface ToastStore {
  toast: Toast | null
  tell: (toast: Omit<Toast, 'id' | 'durationMs'> & { durationMs?: number }) => void
  dismiss: () => void
}

let seq = 0

/** One toast at a time, the newest wins (design: "Toast with Undo for 8 s"). */
export const useToast = create<ToastStore>()((set) => ({
  toast: null,
  tell: (toast) => {
    set({ toast: { durationMs: 5000, ...toast, id: ++seq } })
  },
  dismiss: () => {
    set({ toast: null })
  },
}))
