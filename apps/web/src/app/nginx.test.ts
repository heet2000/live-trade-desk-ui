import { describe, expect, it } from 'vitest'

import nginxConfig from '../../nginx.conf.template?raw'
import nginxHttps from '../../nginx.https.conf.template?raw'

/**
 * Every WebSocket this app opens must get nginx's Upgrade headers, or the Docker frontend forwards the
 * handshake as a plain GET and the socket never opens (the Vite dev server hides this). This guard used to
 * live in the backend repo (tests/unit/test_nginx_websockets.py); the nginx config lives here now.
 * Add a path here when the app opens a new WebSocket.
 */
const WEBSOCKET_PATHS = [
  '/api/v1/ws', // desk channels: live:summary (DeskStream)
]

/** The regex locations whose block passes the Upgrade header. */
function upgradeLocations(): RegExp[] {
  const out: RegExp[] = []
  for (const match of nginxConfig.matchAll(/location\s+~\s+(\S+)\s*\{([\s\S]*?)\n\s*\}/g)) {
    const [, pattern = '', body = ''] = match
    if (/proxy_set_header\s+Upgrade\s+\$http_upgrade/.test(body) && /proxy_http_version\s+1\.1/.test(body))
      out.push(new RegExp(pattern))
  }
  return out
}

describe('nginx config of the Docker frontend', () => {
  it.each(WEBSOCKET_PATHS)('%s gets the WebSocket Upgrade headers', (path) => {
    expect(upgradeLocations().some((pattern) => pattern.test(path))).toBe(true)
  })

  it('plain API calls are not sent through the WebSocket block', () => {
    const upgrades = upgradeLocations()
    for (const path of ['/api/v1/live', '/api/v1/strategies', '/api/ws/stream', '/api/v1/wsx'])
      expect(upgrades.some((pattern) => pattern.test(path))).toBe(false)
  })

  it('HTTPS passes everything on, the WebSocket too', () => {
    expect(nginxHttps).toMatch(/listen 443 ssl;/)
    expect(nginxHttps).toMatch(/proxy_pass http:\/\/127\.0\.0\.1:80;/)
    expect(nginxHttps).toMatch(/proxy_set_header Upgrade \$http_upgrade;/)
    expect(nginxHttps).toMatch(/proxy_set_header Connection \$connection_upgrade;/)
  })

  it('the backend address is filled in at start, never written in', () => {
    expect(nginxConfig.match(/proxy_pass\s+\$\{BACKEND_URL\};/g)).toHaveLength(2)
    expect(nginxConfig).not.toMatch(/proxy_pass\s+http/)
  })
})
