import { createBrowserRouter, Navigate } from 'react-router'

import { LivePage } from '../features/live/LivePage'
import { LoginPage } from '../pages/LoginPage'
import { AppLayout, AppLoading } from './AppLayout'
import { ToStrategy } from './redirects'

/** The app's routes, as new objects on every call.
 *
 * React Router copies route objects but shares their `lazy: {…}` object, and clears its entries once a
 * page has loaded. A second router built from the same objects (each test builds one) would then see an
 * empty `lazy`, skip loading, and fail with "No route matches URL". So every router gets its own copy. */
export function createRoutes() {
  // Live and login load with the app; every other screen is split into its own chunk.
  return [
    { path: '/login', Component: LoginPage },
    {
      path: '/',
      Component: AppLayout,
      HydrateFallback: AppLoading,
      children: [
        { index: true, Component: LivePage },
        {
          path: 'strategies',
          lazy: {
            Component: async () => (await import('../features/strategies/StrategiesHub')).StrategiesHub,
          },
        },
        {
          path: 'strategies/:strategyId',
          lazy: {
            Component: async () =>
              (await import('../features/strategies/StrategyRulesPage')).StrategyRulesPage,
          },
        },
        // the strategy's sub-pages of the first version of this app (chart, engine, lifecycle, backtests)
        { path: 'strategies/:strategyId/*', Component: ToStrategy },
        {
          path: 'backtests',
          lazy: { Component: async () => (await import('../pages/BacktestsPage')).BacktestsPage },
        },
        {
          path: 'journal',
          lazy: { Component: async () => (await import('../features/journal/JournalPage')).JournalPage },
        },
        {
          path: 'journal/gold',
          lazy: { Component: async () => (await import('../pages/JournalPage')).JournalPage },
        },
        {
          path: 'markets',
          lazy: { Component: async () => (await import('../pages/InstrumentsPage')).InstrumentsPage },
        },
        { path: 'risk', lazy: { Component: async () => (await import('../pages/RiskPage')).RiskPage } },
        {
          path: 'settings',
          lazy: { Component: async () => (await import('../pages/SettingsPage')).SettingsPage },
        },
        { path: 'terminal', element: <Navigate to="/" replace /> },
        { path: 'registry', element: <Navigate to="/strategies" replace /> },
        { path: 'gold-petal', element: <Navigate to="/strategies" replace /> },
        { path: 'instruments', element: <Navigate to="/markets" replace /> },
        { path: 's/:strategyId', Component: ToStrategy },
        { path: '*', element: <Navigate to="/" replace /> },
      ],
    },
  ]
}

export const router = createBrowserRouter(createRoutes())
