import { createBrowserRouter, Navigate } from 'react-router'

import { LivePage } from '../features/live/LivePage'
import { LoginPage } from '../pages/LoginPage'
import { AppLayout, AppLoading } from './AppLayout'
import { ErrorPage } from './ErrorPage'
import { ToStrategy } from './redirects'

/** The app's routes, as new objects on every call.
 *
 * React Router copies route objects but shares their `lazy: {…}` object, and clears its entries once a
 * page has loaded. A second router built from the same objects (each test builds one) would then see an
 * empty `lazy`, skip loading, and fail with "No route matches URL". So every router gets its own copy. */
export function createRoutes() {
  // Live and login load with the app; every other screen is split into its own chunk.
  return [
    { path: '/login', Component: LoginPage, ErrorBoundary: ErrorPage },
    {
      path: '/',
      Component: AppLayout,
      ErrorBoundary: ErrorPage,
      HydrateFallback: AppLoading,
      children: [
        {
          // inside the layout: a page that breaks leaves the left rail in place
          ErrorBoundary: ErrorPage,
          children: [
            { index: true, Component: LivePage },
            {
              path: 'strategies',
              lazy: {
                Component: async () => (await import('../features/strategies/StrategiesPage')).StrategiesPage,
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
              path: 'pnl',
              lazy: { Component: async () => (await import('../features/pnl/PnlPage')).PnlPage },
            },
            {
              path: 'desk',
              lazy: { Component: async () => (await import('../features/desk/DeskPage')).DeskPage },
            },
            {
              path: 'settings',
              lazy: { Component: async () => (await import('../pages/SettingsPage')).SettingsPage },
            },
            { path: 'registry', element: <Navigate to="/strategies" replace /> },
            { path: 'gold-petal', element: <Navigate to="/strategies" replace /> },
            { path: 's/:strategyId', Component: ToStrategy },
            // every other old address (terminal, backtests, journal, markets, risk) opens Live
            { path: '*', element: <Navigate to="/" replace /> },
          ],
        },
      ],
    },
  ]
}

export const router = createBrowserRouter(createRoutes())
