import { create } from 'zustand'

import type { IconName } from '@desk/ui-kit'

export interface Toast {
  id: number
  icon: IconName
  tone: 'pos' | 'neg' | 'mut'
  text: string
  action?: { label: string; run: () => void }
  /** 0: stays until dismissed. */
  ms: number
}

interface ToastStore {
  toast: Toast | null
  tell: (t: Omit<Toast, 'id' | 'ms'> & { ms?: number }) => void
  dismiss: () => void
}

let seq = 0

/** One toast at a time, the newest wins (design: "Toast with Undo for 8 s"). */
export const useToast = create<ToastStore>()((set) => ({
  toast: null,
  tell: (t) => {
    set({ toast: { ms: 5000, ...t, id: ++seq } })
  },
  dismiss: () => {
    set({ toast: null })
  },
}))
