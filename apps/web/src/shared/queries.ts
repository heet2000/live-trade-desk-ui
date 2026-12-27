import { useQuery } from '@tanstack/react-query'

import { api, type Schemas } from '@desk/api-client'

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
