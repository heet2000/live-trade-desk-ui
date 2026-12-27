import '@desk/config/vitest-setup'
import { vi } from 'vitest'

vi.mock('lightweight-charts', () => import('./fakeChart'))
