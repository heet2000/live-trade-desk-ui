import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { RouterProvider } from 'react-router/dom'

import '@desk/ui-kit/theme.css'
import '@desk/ui-kit/components.css'
import { router } from './app/router'
import { canRetry } from '@desk/api-client'
import { applyTheme, useDisplaySettings, watchSystemTheme } from './lib/displaySettings'

applyTheme(useDisplaySettings.getState().theme)
watchSystemTheme()

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 5_000,
      refetchOnWindowFocus: false,
      retry: (count, error) => canRetry(error) && count < 2,
    },
  },
})

const root = document.getElementById('root')
if (!root) throw new Error('Missing #root element')

createRoot(root).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>
  </StrictMode>,
)
