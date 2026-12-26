import { createBrowserRouter, Navigate } from 'react-router'

import { LivePage } from '../features/live/LivePage'
import { LoginPage } from '../pages/LoginPage'
import { AppLayout } from './AppLayout'
import { ToStrategy } from './redirects'

// Live and login load with the app; every other screen is split into its own chunk.
export const routes = [
  { path: '/login', Component: LoginPage },
  {
    path: '/',
    Component: AppLayout,
    children: [
      { index: true, Component: LivePage },
      {
        path: 'strategies',
        lazy: { Component: async () => (await import('../features/strategies/StrategiesHub')).StrategiesHub },
      },
      {
        path: 'strategies/:strategyId',
        lazy: { Component: async () => (await import('./StrategyShells')).StrategyShell },
        children: [
          {
            index: true,
            lazy: {
              Component: async () =>
                (await import('../features/strategies/StrategyOverview')).StrategyOverview,
            },
          },
          {
            path: 'chart',
            lazy: {
              Component: async () =>
                (await import('../features/strategies/StrategyChartPage')).StrategyChartPage,
            },
          },
          {
            path: 'engine',
            lazy: {
              Component: async () => (await import('../features/gold-petal/GoldPetalPage')).GoldPetalPage,
            },
          },
          {
            path: 'dashboard',
            lazy: { Component: async () => (await import('../pages/DashboardPage')).DashboardPage },
          },
          {
            path: 'lifecycle',
            lazy: {
              Component: async () => (await import('../features/lifecycle/LifecyclePage')).LifecyclePage,
            },
          },
          {
            path: 'backtests',
            lazy: { Component: async () => (await import('../features/lab/LabRunsPage')).LabRunsPage },
          },
          {
            path: 'backtests/:backtestId',
            lazy: { Component: async () => (await import('../features/lab/LabReportPage')).LabReportPage },
          },
        ],
      },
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

export const router = createBrowserRouter(routes)
