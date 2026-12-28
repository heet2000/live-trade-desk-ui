import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

import { api, type Schemas } from '@desk/api-client'
import { useDisplaySettings } from '../lib/displaySettings'

export type User = Schemas['UserOut']
export type UserSettings = Schemas['UserSettings']

export const keys = {
  account: ['me'] as const,
  settings: ['settings'] as const,
}

export function useMe() {
  return useQuery({
    queryKey: keys.account,
    queryFn: () => api<User>('/api/auth/me'),
    retry: false,
    staleTime: 60_000,
  })
}

export function useSettings() {
  return useQuery({
    queryKey: keys.settings,
    queryFn: () => api<UserSettings>('/api/settings'),
    staleTime: 30_000,
  })
}

/** Saves the settings. The page shows them at once, and goes back to the old ones when the backend refuses them. */
export function useSaveSettings() {
  const queryClient = useQueryClient()
  const show = (settings: UserSettings) => {
    queryClient.setQueryData(keys.settings, settings)
    const { setTimeZone, setTheme } = useDisplaySettings.getState()
    setTimeZone(settings.display.timezone)
    setTheme(settings.display.theme)
  }
  return useMutation({
    scope: { id: 'settings' }, // two quick changes are saved in their order
    mutationFn: (settings: UserSettings) =>
      api<UserSettings>('/api/settings', { method: 'PUT', json: settings }),
    onMutate: async (settings) => {
      await queryClient.cancelQueries({ queryKey: keys.settings })
      const before = queryClient.getQueryData<UserSettings>(keys.settings)
      show(settings)
      return before
    },
    onError: (_error, _settings, before) => {
      if (before) show(before)
    },
  })
}
