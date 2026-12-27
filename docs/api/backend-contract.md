# Backend work for the new frontend: API contract and repo changes

Version 2 · 27 December 2026 (version 1: 26 December 2026)

> **Status, 27 December 2026: the backend has built this.** The Live Trades API (section 3), the `live:summary`
> channel (section 4), one registry for every engine with the `engine` field (section 2.1, items 1 and 2) and the
> removal of the old frontend (section 8) are in the Live-Trading-Dashboard repository. Checked against its code
> and its running API. What differs from version 1:
>
> - **Strategy pages changed (the owner's decision, 27 December).** The frontend no longer has per-strategy
>   sub-pages (engine tab, live chart, lifecycle and gates, per-strategy backtests). Strategies shows one banner per
>   registered strategy; a click shows that strategy's **rules as a PDF**. Of section 2.2 the frontend now calls only
>   `GET /api/v1/strategies`, `GET /api/v1/strategies/{id}`, `GET /api/v1/strategies/{id}/drift` (Journal) and
>   the new `GET /api/v1/strategies/{id}/rules.pdf`. The rest of 2.2 and the engine pages listed under it are no
>   longer called. `RegistryDetail.spec` (2.1, item 3) is not shown any more.
> - **Still open on the backend:** `GET /api/v1/strategies/{id}/rules.pdf`. Until it exists the page says "The rules
>   PDF is not available yet". The request, with its reason and use case, is in
>   [backend-changes.md](backend-changes.md) (PDF next to it).
> - **Section 4, timing as built:** while a trade is open and its market is open, the server sends a frame at least
>   every 1.75 s; the socket itself sends `{type: "hb"}` after 10 s with nothing else. `feed.status` turns `stale`
>   when an open market has had no price for 5 s. Version 1 said the frontend marks prices stale "after 5 s without
>   a frame"; that was wrong (a quiet, closed market sends no frames). The frontend now shows "Prices stopped" only
>   when `feed.status` is `stale`, the socket is reconnecting or offline, or nothing at all (frames or heartbeats)
>   came for 25 s.
> - **Errors (3.9):** as listed, including the 404 codes. A 404 or 501 *without* a code means "this backend has no
>   such API"; with a code it is the API's own answer, and the frontend shows its message.
> - **Not in the API:** the end of a "pause for today" (`paused_until` is stored, not sent). The frontend has no
>   Resume button, so it does not need it.

This document is the whole brief for the backend work in the **Live-Trading-Dashboard** repository
(github.com/heet2000/Live-Trading-Dashboard). Hand it to Claude Code opened in that repository. It covers:

1. what the new frontend does and does not do (section 1);
2. the strategy list: every strategy of every engine from one API (section 2);
3. the Live Trades API and WebSocket channel (sections 3 to 5);
4. the endpoints the frontend still calls, which must keep working unchanged (section 6);
5. the endpoints the frontend no longer calls (section 7);
6. how to remove the old frontend from the backend repository, and every configuration change there (section 8);
7. the tests the work needs (section 9) and how to run both repositories side by side (section 10).

Rules that hold for all of it, from the backend repository's own CLAUDE.md: **paper trading only** (no real
broker orders); no secrets in code or Git; every feature comes with its tests; remove what is no longer used;
run the regression tests before every commit; never edit a golden file.

---

## 1. The new frontend in one page

The frontend now lives in its own repository, **live-trade-desk-ui** (github.com/heet2000/live-trade-desk-ui).
It runs on **http://localhost:3000** (Vite dev server or a Docker nginx container) and reaches the backend only
through **`/api`** on its own origin: the dev server and nginx proxy `/api` (REST and WebSockets) to
`http://localhost:8000` (`host.docker.internal:8000` from Docker). The session cookie therefore stays
same-origin; CORS matters only for tools that call the backend directly.

Left rail: **Live** (home), **Strategies**, **Backtests**, **Journal**, **Markets**, **Risk**, **Settings**, a theme
switch, a "Paper" label and a **Kill switch** that stops everything.

What the frontend does **not** do any more (the user's decision):

- It never registers a strategy: no "New strategy" form, no PDF import, no rule review.
- It never changes a strategy: no settings or parameter edits, no lifecycle moves (approve, start paper, pause,
  resume, retire, go live), no gate-setting edits, no presets, no per-strategy kill switch, no Gold Petal pause,
  no replay-speed buttons.
- It never starts a backtest or asks for suggestions; it only shows runs and suggestions that exist.

Strategy pages are **view only**: everything they show comes from the backend. The backend registers strategies
(by script, CLI or its own admin path: the backend's choice) and serves all of them, with their full rules, from
one list API (section 2).

What the frontend still does: sign-in and sign-out, the Live Trades actions on open trades (close one, close part,
move stop or target, close all of one instrument, kill switch: section 3), app settings, risk limits, broker and
FYERS settings, journal notes, cost estimates.

Display rules the backend can rely on: times are sent in UTC (ISO-8601 with `Z`) and shown in New York time by
default (UTC or India on request); the frontend never computes trading numbers the API does not give. It derives
P&L at a price only from `pointValue` (section 3.2) and labels such figures "about".

---

## 2. Strategies: one list, every engine, full rules

### 2.1 What changes

Today `GET /api/v1/strategies` lists only the strategy registry. Gold Petal Plan B and the XAU/USD replay
strategies (`/api/strategies`) live outside it, so the old frontend merged three APIs and filled in Gold Petal's
name, instrument and timeframe itself. That must go: **the registry becomes the one list of every strategy of
every engine.**

1. **Register every strategy in the registry**, whichever engine runs it:
   - runtime strategies (already there);
   - **Gold Petal Plan B** (engine `gold-petal`), for example as `gold-petal-plan-b`;
   - each **XAU/USD replay** strategy of `/api/strategies` (engine `xau-replay`), for example the Gold A+B module
     and the EMA demo. Pick stable ids (`[a-z0-9][a-z0-9-]{0,63}`, as the registry already requires).
   Each one gets a state (for example `PAPER_TRADING` when it is running), versions and an audit trail like any
   registry strategy. Registration happens in the backend only (a seed step, a script or a CLI); the frontend
   never posts it.
2. **Add an `engine` field** to `RegistryRow` and `RegistryDetail`:
   `engine: "runtime" | "gold-petal" | "xau-replay"` (required, never null). The frontend treats a row without it
   as `runtime`, so the change is backward compatible, but every row must send it.
3. **Send the rules of every strategy** in `RegistryDetail.spec` (the existing `StrategySpec` v1). For strategies
   written in code (Gold Petal Plan B, Gold A+B), use the spec's code parts (`CodeEntry`, `CodeSizing`, `code`)
   and describe each rule in plain words in the entry's `when` text, with the real numbers (times, multiples,
   limits) in the other fields. The frontend shows the spec section by section exactly as sent (Basics, Sessions,
   Indicators, Entry rules, Exits, Position size, Limits, Execution, Code); it computes and invents nothing.
   `spec: null` shows "The rules are written in code (codeModule) in the backend" when `codeModule` is set, else
   "The backend sent no rules for this strategy". Aim for no strategy without a spec.

### 2.2 Endpoints the strategy pages call (each must answer for **every** registered strategy)

| Call | Used by | Notes |
|---|---|---|
| `GET /api/v1/strategies` → `RegistryRow[]` | Strategies list | every engine; with `engine` |
| `GET /api/v1/strategies/{id}` → `RegistryDetail` | strategy header, Overview | with `engine` and `spec` |
| `GET /api/v1/strategies/{id}/audit` → `StateChange[]` | Overview | |
| `GET /api/v1/strategies/{id}/gates` → `GateReport` | Lifecycle and gates | for every engine; gates that do not apply: `passed: null` and an `actual` saying why |
| `GET /api/v1/alerts?strategyId={id}&limit=20` | Lifecycle and gates | |
| `GET /api/v1/strategies/{id}/drift` | Journal | |
| `GET /api/v1/strategies/{id}/backtests` → `BacktestRun[]` | Backtests tab | `[]` is fine when an engine has no lab runs |
| `GET /api/v1/strategies/{id}/backtests/options` | Backtests tab header | 404 is shown as an error: answer it for every strategy |
| `GET /api/v1/strategies/{id}/backtests/{bid}` (+ `/trades`, `/report.pdf`, `/suggestions`) | report | unchanged |
| `GET /api/v1/bff/strategies/{id}/tab` | Live chart tab (engine `runtime` only) | unchanged |

Per engine, the strategy page shows one engine tab:

- `runtime`: **Live chart** (`/strategies/{id}/chart`): `GET /api/v1/bff/strategies/{id}/tab` and the
  `strategy:{id}:*` channels of `/api/v1/ws`, unchanged.
- `gold-petal`: **Engine** (`/strategies/{id}/engine`): the existing Gold Petal page
  (`GET /api/v1/gold-petal/snapshot`, `/trades`, `/events`, `/performance`, WebSocket `/api/v1/gold-petal/live`),
  unchanged.
- `xau-replay`: **Dashboard** (`/strategies/{id}/dashboard`): the existing XAU/USD dashboard
  (`GET /api/bff/dashboard`, WebSocket `/api/ws/stream`, `GET /api/market/candles`), unchanged.

The list's "Open trades" column counts Live Trades (section 3) by `strategyId`, so `LiveTrade.strategyId` must
equal the registry id of the strategy.

### 2.3 Example row

```json
{
  "strategyId": "gold-petal-plan-b",
  "name": "Gold Petal Plan B",
  "engine": "gold-petal",
  "state": "PAPER_TRADING",
  "version": 1,
  "instruments": ["MCX:GOLDPETAL"],
  "timeframe": "1m",
  "codeModule": "app.gold_petal",
  "lastBacktest": null,
  "updatedAt": "2026-12-26T09:15:00Z"
}
```

---

## 3. Live Trades: REST

Live Trades is the home page: every **open paper trade of every strategy of every engine**, grouped by
instrument (one tab per instrument), with live P&L in rupees. One new API merges the three paper engines:

| Engine | Today's API | Trades |
|---|---|---|
| `runtime` (multi-strategy runtime) | `/api/v1/terminal`, `/api/v1/strategies/{id}/positions` | positions per strategy |
| `gold-petal` (MCX Gold Petal, FYERS) | `/api/v1/gold-petal/*` | HAB, MRB, Trend Trade positions |
| `xau-replay` (XAU/USD replay) | `/api/paper/*`, `/api/bff/dashboard` | Module A / B positions |

The frontend types are in `packages/live-stream/src/live-types.ts` of the frontend repo; they match this section.
Once built, export the models in the OpenAPI schema (the frontend runs `make gen-types`).

### 3.1 Common rules

- **Base path** `/api/v1/live`. Session cookie auth, like every `/api/v1` route; 401 without a session.
- **Times** UTC, ISO-8601 with `Z`. **Money** in rupees (INR), numbers (not strings). **Prices** in the
  instrument's own currency and decimals.
- **Errors**: FastAPI style with a code: `{"detail": {"code": "STOP_WRONG_SIDE", "message": "…"}}`. The frontend
  shows `message` to the user, so write it in plain words with the numbers (for example "The stop must be below
  9,820 for a buy."). Codes: section 3.8.
- **Idempotency**: every POST and PATCH carries an `Idempotency-Key` header (a UUID, new per user action). A
  repeat with the same key within 24 hours returns the first answer and does nothing again. A missing key: 400
  `IDEMPOTENCY_KEY_REQUIRED`.
- **Not built yet**: until these routes exist, the frontend gets 404 and shows "Live Trades is not available
  yet". Do not answer 200 with partial data.
- **Paper only**: every action works on paper positions of the paper engines. Nothing reaches a real broker.

### 3.2 Models

`LiveSnapshot`

| Field | Type | Meaning |
|---|---|---|
| `asOf` | string (UTC) | when the snapshot was built |
| `currency` | `"INR"` | always rupees |
| `feed` | `{status: "live" \| "stale", lastTickAt: string \| null}` | `stale` when no price arrived for 5 s while a market of an open trade is open |
| `strategiesRunning` | int | strategies in paper trading (any engine), for "waiting for a signal" |
| `instruments` | `LiveInstrument[]` | instruments with an open trade, a trade closed today, or a running strategy |

`LiveInstrument`

| Field | Type | Meaning |
|---|---|---|
| `instrumentId` | string | URL-safe id, unique, stable (for example `MCX-GOLDPETAL`, `FX-XAUUSD`) |
| `name` | string | tab name ("Gold Petal") |
| `description` | string | "Gold Petal Jan, MCX" or "XAU/USD spot, P&L in ₹" |
| `exchange` | string | "MCX", "NSE", "BSE", "Spot" |
| `unit` | string | unit of `qty`: "g", "lot", "oz" |
| `priceDecimals` | int | decimals to show |
| `tickSize` | number | smallest price step (stops and targets are snapped to it) |
| `pointValue` | number | **rupees per 1.0 price move per 1 unit of qty**, lot size and currency rate included |
| `last` | number | live price |
| `changeToday` | number | price change since the previous session's close |
| `lastPriceAt` | string \| null | time of `last` |
| `bookedToday` | number | rupees booked today in this instrument, after costs |
| `trades` | `LiveTrade[]` | open trades, oldest first |
| `closedToday` | `LiveClosedTrade[]` | trades closed today (India trading day), newest first |

`LiveTrade`

| Field | Type | Meaning |
|---|---|---|
| `tradeKey` | string | opaque, URL-safe, unique across engines, stable for the trade's life; prefix by engine, for example `rt-…`, `gp-1842`, `xr-…` |
| `engine` | `"runtime" \| "gold-petal" \| "xau-replay"` | for the backend's routing; the UI never shows it |
| `strategyId` | string | registry id (section 2) |
| `strategyName` | string | short label for rows and filter chips ("HAB", "ORB 15m", "Module A") |
| `side` | `"buy" \| "sell"` | |
| `qty` | number | units still open |
| `qtyOpened` | number | units at entry |
| `entry` | number | average entry price |
| `stop` | number | current stop |
| `target` | number \| null | null: exits on a trailing stop only |
| `initialRisk` | number | price distance entry → first stop (> 0), for R multiples |
| `openedAt` | string (UTC) | |
| `status` | `"open" \| "closing" \| "close_failed"` | `closing` while a close is in flight |
| `statusMessage` | string \| null | why the last close failed, in plain words |
| `history` | `LiveHistoryItem[]` | oldest first, starting with `opened` |
| `can` | `{close: bool, closePart: bool, editLevels: bool}` | what this engine allows now (false hides or disables the button) |

`LiveHistoryItem`: `{at, kind: "opened" | "stop_moved" | "target_set" | "partly_closed", price: number | null,
qty: number | null}`. `price` is the fill (opened, partly_closed) or the new level (stop_moved, target_set;
null = trailing). `qty` is set for opened and partly_closed.

`LiveClosedTrade`: `{tradeKey, strategyName, side, qty, closedAt, reason, pnl}` with
`reason: "target" | "stop" | "trailing_stop" | "manual" | "kill_switch" | "time" | "other"` and `pnl` the rupees
booked by that exit **after costs**.

**P&L the frontend shows** (gross, before costs, labelled "about" where it is an estimate):
`(price − entry) × (+1 buy, −1 sell) × qty × pointValue`, rounded to whole rupees. So `pointValue` must make that
formula right for every instrument:

- MCX Gold Petal: rupees per ₹1 move per 1 g (lot size 1 g) → `pointValue = 1`.
- XAU/USD (priced in USD per oz): rupees per $1 move per 1 oz = the **USD→INR rate** used by the backend. Take the
  rate from one place in the backend (a setting such as `USDINR_RATE` in `.env`, or a feed), not from the
  frontend, and use the same rate for `bookedToday` and `pnl`.
- Lots: include the lot multiplier.

### 3.3 `GET /api/v1/live` → `LiveSnapshot`

The first paint of the page. Merges the three engines. Instruments with no open trade, no trade closed today and no
running strategy are left out. 200 always when signed in (an engine that is down simply has no trades, and its
running strategies still count).

### 3.4 `POST /api/v1/live/trades/{tradeKey}/close`

Body `{"qty": number | null}`: `null` closes the whole trade; a number closes that many units
(1 ≤ qty < trade.qty; else 422 `BAD_QTY`). Closes at market on the paper engine that holds it.

Answer **202** `{"accepted": ["<tradeKey>"]}` once the engine has the order; the trade then shows
`status: "closing"` and leaves `trades` (or shrinks, for a part close) when filled, appearing in `closedToday`
with `reason: "manual"`. If the engine cannot fill: `status: "close_failed"` with `statusMessage`.

Errors: 404 `TRADE_NOT_FOUND`, 409 `TRADE_CLOSING` (a close is already in flight), 409 `NOT_ALLOWED`
(`can.close`/`can.closePart` false), 422 `BAD_QTY`, 503 `ENGINE_OFFLINE`.

### 3.5 `PATCH /api/v1/live/trades/{tradeKey}/levels` → `LiveTrade`

Body `{"stop": number, "target": number | null}`. Sets both at once (the frontend always sends both; the
"stop to entry" menu sends `stop = entry`). Snap to `tickSize`. Rules, checked against the live price:

- buy: `stop < last`, and `target > last` or null; sell: `stop > last`, and `target < last` or null.

Errors: 422 `STOP_WRONG_SIDE`, 422 `TARGET_WRONG_SIDE` (message with the live price), 404 `TRADE_NOT_FOUND`,
409 `NOT_ALLOWED` (`can.editLevels` false), 409 `TRADE_CLOSING`, 503 `ENGINE_OFFLINE`. Add `stop_moved` /
`target_set` history items.

### 3.6 `POST /api/v1/live/instruments/{instrumentId}/close-all`

Body `{"pauseStrategies": boolean}`. Closes every open trade of that instrument (all engines) at market.
`pauseStrategies: true` also pauses, **for the rest of today's trading day** (India time), every strategy that has
a trade in it: no new entries until the next session opens, then they resume by themselves. Write the pause in the
audit trail with reason "paused for today from Live trades".

Answer 202 `{"accepted": [tradeKeys…]}`. Errors: 404 `INSTRUMENT_NOT_FOUND`, 503 `ENGINE_OFFLINE` (if one engine
is down, close what you can, answer 202 with what was accepted, and mark the rest `close_failed`).

### 3.7 `POST /api/v1/live/kill-switch`

Body `{"confirm": "STOP"}` (exactly; else 422 `CONFIRM_REQUIRED`). Closes **every** open trade of every engine at
market and pauses **every** strategy for the rest of today's trading day. Reuse the engines' own kill switches
(`/api/paper/kill-switch`, `/api/v1/strategies/{id}/kill-switch`, Gold Petal pause) inside the backend. Closed
trades get `reason: "kill_switch"`. Answer 202 `{"accepted": [tradeKeys…]}`. Write it to the audit trail.

### 3.8 `GET /api/v1/live/trades/{tradeKey}/prices?points=60` → `{"points": [{"t": string, "p": number}]}`

The instrument's price since the trade opened, at most `points` evenly spaced samples (1 ≤ points ≤ 500), oldest
first, the last one ≈ the live price. For the small chart in the trade's side panel. 404 `TRADE_NOT_FOUND`. If an
engine has no history, return `{"points": []}`: the chart then shows only the level lines.

### 3.9 Error codes

| Code | HTTP | When |
|---|---|---|
| `IDEMPOTENCY_KEY_REQUIRED` | 400 | POST/PATCH without the header |
| `TRADE_NOT_FOUND` | 404 | unknown or already closed `tradeKey` |
| `INSTRUMENT_NOT_FOUND` | 404 | unknown `instrumentId` |
| `TRADE_CLOSING` | 409 | a close is in flight |
| `NOT_ALLOWED` | 409 | the engine does not allow it (`can.*` false) |
| `STOP_WRONG_SIDE` | 422 | stop on the wrong side of the live price |
| `TARGET_WRONG_SIDE` | 422 | target on the wrong side of the live price |
| `BAD_QTY` | 422 | part close quantity out of range |
| `CONFIRM_REQUIRED` | 422 | kill switch without `"STOP"` |
| `ENGINE_OFFLINE` | 503 | the engine holding the trade is not running |

---

## 4. Live Trades: WebSocket channel `live:summary`

On the existing multiplexed socket **`/api/v1/ws`** (same protocol as the `strategy:*` channels: `subscribe`,
`unsubscribe`, `resync`, `ping`; frames `{ch, seq, type, at, data}`; msgpack by default, JSON with `?codec=json`).

- Channel name: **`live:summary`** (no strategy id).
- On subscribe: a `snapshot` frame with the whole `LiveSnapshot` (same as `GET /api/v1/live`).
- Then frames carry the **whole `LiveSnapshot` every time** (`type` may be `snapshot` or `delta`; the frontend
  replaces its copy either way), at most **4 per second**, and only when something changed (price, trade, status).
  `seq` goes up by one per frame; after a gap the client sends `resync` and expects a `snapshot`.
- With open trades and a market open, send at least one frame every 2 s (built: every 1.75 s). A closed market or
  a page without open trades may stay quiet: the frontend does not take silence alone as stale prices (see the
  status note at the top).

Add the channel to the socket's allowed channel names (today `strategy:…` and `terminal:summary`).

---

## 5. Notes for building it

- One service module (for example `app/live/`) builds `LiveSnapshot` from the three engines; the REST route and
  the channel publisher both use it. Each engine gets a small adapter: list open trades, close, set levels.
- `tradeKey` → engine routing by prefix; keep the engine's own id inside the key.
- The live price per instrument comes from the engine that trades it (FYERS ticks for Gold Petal, the replay clock
  for XAU/USD, the runtime's feed).
- `bookedToday` and `closedToday`: from each engine's journal for today's trading day (India time).
- Pausing "for today" must survive a restart of the engine processes (store it, for example in the registry
  state with an expiry, and resume at the next session open).

---

## 6. Endpoints the frontend still calls (keep them working, unchanged)

Auth: `POST /api/auth/login`, `/api/auth/demo`, `/api/auth/forgot`, `/api/auth/logout`, `GET /api/auth/me`.
Settings: `GET/PUT /api/settings`, `POST /api/settings/test-connection`.
XAU/USD replay: `GET /api/bff/dashboard`, `GET /api/paper/account`, `GET/POST /api/paper/kill-switch` and
`POST /api/paper/engine` (resume, from the Risk page), `GET /api/market/candles`, WebSocket `/api/ws/stream`.
Risk: `GET /api/risk`, `PUT /api/risk/limits`, `POST /api/risk/limits/reset`.
Backtests page: `GET /api/backtests`, `GET /api/backtests/{id}`, `GET /api/backtests/{id}/trades`,
`GET /api/backtests/{id}/trades.csv`.
Journal: `GET /api/journal/trades`, `/api/journal/trades.csv`, `PUT /api/journal/trades/{id}/note`,
`GET /api/v1/journal/entries`, `GET /api/v1/journal/stats`.
Registry, lifecycle and lab (read only): section 2.2.
Runtime strategies: `GET /api/v1/bff/strategies/{id}/tab`, WebSocket `/api/v1/ws` (+ `/api/v1/ws/stream`,
`/api/v1/ws/terminal`).
Gold Petal: `GET /api/v1/gold-petal/snapshot`, `/trades`, `/events`, `/performance`, WebSocket
`/api/v1/gold-petal/live`.
Markets: `GET /api/v1/instruments`, `GET /api/v1/instruments/{id}`, `POST /api/v1/costs/estimate`.
Brokers and FYERS (Settings): `GET/POST /api/v1/broker-accounts`, `DELETE /api/v1/broker-accounts/{id}`,
`POST /api/v1/broker-accounts/{id}/check`, `GET /api/v1/broker/status`, `GET /api/v1/fyers`,
`PUT /api/v1/fyers/config`, `POST /api/v1/fyers/login`, `POST/DELETE /api/v1/fyers/token`,
`GET /api/v1/fyers/datasets`, `POST /api/v1/fyers/imports`, `PUT /api/v1/fyers/sync-options`,
`POST /api/v1/fyers/sync`.
Alerts: `GET /api/v1/alerts`.
New: everything in sections 2 to 4.

The frontend also needs **`GET /openapi.json`** and the script `app.scripts.export_openapi` (its
`make gen-types` runs `cd $BACKEND_REPO/backend && uv run python -m app.scripts.export_openapi openapi.json`).

## 7. Endpoints the frontend no longer calls

The backend may keep them for its own scripts or remove them; nothing in the frontend depends on them:
`POST /api/v1/strategies`, `/api/v1/spec-imports/*`, `POST /api/v1/strategies/{id}/transitions`,
`/approval`, `/paper`, `/live`, `PUT /api/v1/strategies/{id}/gates/settings`,
`POST /api/v1/strategies/{id}/kill-switch`, `POST /api/v1/strategies/{id}/backtests`,
`POST …/backtests/{bid}/suggestions`, `POST /api/backtests`, `GET/POST/PATCH /api/strategies*`
(deploy, duplicate, presets), `PUT /api/v1/gold-petal/pause`, `POST /api/paper/engine` with `speed`,
`GET /api/v1/bff/terminal`, `POST /api/v1/terminal/flatten-all`. Whatever is removed, remove with its tests,
schemas and docs (the backend's "remove what is no longer used" rule).

---

## 8. Removing the old frontend from the backend repository

Do this on a new branch (for example `remove-frontend`), as small commits, and open one pull request. The
frontend is not lost: it lives on, restyled, in live-trade-desk-ui.

### 8.1 Delete

| Path | What it was |
|---|---|
| `apps/` | the React app (`apps/web`: Vite, Dockerfile, nginx.conf, Playwright e2e) |
| `packages/` | ui-kit, charts, api-client, live-stream, strategy-spec, config |
| `package.json`, `pnpm-lock.yaml`, `pnpm-workspace.yaml`, `turbo.json` | the pnpm/Turborepo workspace |
| `.prettierrc.json`, `.prettierignore` | Prettier (frontend only) |
| `node_modules/` (local, not in Git) | |

### 8.2 Docker compose

- `infra/docker-compose.yml`: delete the **`frontend`** service (build `apps/web/Dockerfile`, image
  `xauusd-desk-frontend:local`, port `127.0.0.1:${WEB_PORT:-8080}:80`) and any `depends_on` that names it.
  Keep the backend published on **`127.0.0.1:8000`** (the new frontend's proxy needs it on the Mac).
- `infra/docker-compose.dev.yml`: delete the `frontend` override (the pnpm/Vite dev server on 5173).

### 8.3 Makefile

- `.PHONY`: drop `test-frontend`, `e2e`, `dev-frontend`, `install-frontend`.
- `setup`, `up`: the "Open http://localhost:8080" messages become: "API on http://localhost:8000 (docs at
  /docs). Start the frontend from the live-trade-desk-ui repository: make dev, then open http://localhost:3000".
- `dev-up`: drop "Vite dev server on :8080" from its help text.
- `gen-types`: keep only the OpenAPI export (`openapi` target); drop
  `pnpm --filter @desk/api-client gen && pnpm --filter @desk/strategy-spec gen`. The frontend repository
  generates its own types from `backend/openapi.json`.
- `test`: becomes `test-backend` only. Delete `test-frontend`, `e2e`, `install-frontend`, `dev-frontend`.
- `lint`, `typecheck`, `fmt`: drop the `pnpm turbo …` / `pnpm format…` lines, keep ruff and mypy.
- `clean`: drop `apps/web/dist`.

### 8.4 Environment and backend settings

- `.env.example`: `CORS_ORIGINS=http://localhost:3000` (was `http://localhost:5173,http://localhost:8080`);
  delete `WEB_PORT=8080`. Add the USD→INR rate setting if you choose that route (section 3.2).
- `backend/app/core/config.py`: default `cors_origins` → `["http://localhost:3000"]`.
- Each person's own `.env`: the same `CORS_ORIGINS` change (say so in the README; `.env` is not in Git).

### 8.5 Backend code and tests that read frontend files

| File | Change |
|---|---|
| `backend/tests/unit/test_nginx_websockets.py` | delete: nginx is in the frontend repo now, and the same guard is there (`apps/web/src/app/nginx.test.ts`). When you add a WebSocket route, tell the frontend repo to add its path there. |
| `backend/tests/unit/test_report_pdf.py` · `test_exit_labels_are_the_screens` | stop reading `packages/ui-kit/src/format.ts`; compare `report_pdf.EXIT_LABEL` with this fixed table (the screen's labels): target Target · stop Stop · trailing Trailing stop · breakeven Breakeven · daily_check End of day · max_hold Max hold · time_exit Time exit · end_of_data End of data · kill_switch Kill switch · risk_flatten Risk flatten · signal_exit Opposite signal · sl Stop loss · tp Target · trailing_sl Trailing stop · trailing_tp Trailing target · time Time exit · manual Manual · session_end Session end · signal Strategy signal |
| `backend/app/lab/report_pdf.py` | the comment that points at `packages/ui-kit/src/format.ts`: point at the test instead |
| `backend/app/scripts/export_spec_schema.py` | the default path `packages/strategy-spec/schema/strategy-spec.v1.json` → a backend path such as `backend/app/strategies/schema/strategy-spec.v1.json` (or delete the script and the file check if no one needs the JSON Schema file) |
| `backend/tests/unit/test_spec.py` · `SCHEMA_FILE` | the same new path (or drop the file comparison with the script) |
| `backend/app/strategies/spec.py` | the docstring naming `packages/strategy-spec/...`: the new path |

### 8.6 CI, hooks, docs, Claude settings

- `.github/workflows/ci.yml`: delete the whole **`frontend`** job (pnpm, Node, lint, StrategySpec `gen:check`,
  coverage, build). Keep the backend jobs; the "OpenAPI schema is up to date" step stays.
- `.pre-commit-config.yaml`: delete the `eslint`, `prettier`, `tsc` and `vitest-related` hooks (they match
  `apps/` and `packages/`). Keep ruff, mypy and pytest-fast.
- `.gitattributes`, `.gitignore`, `.dockerignore`: delete Node/pnpm/`apps`/`packages` lines (`node_modules`,
  `dist`, `coverage`, `playwright-report`, `test-results`, `.turbo`) when nothing else needs them.
- `CLAUDE.md`: delete the Frontend line (pnpm + Turborepo, `apps/web`, packages) and design rules that are only
  about screens; add "The frontend is in github.com/heet2000/live-trade-desk-ui; it calls this API through /api.
  A change to an endpoint it uses (that repo's docs/api/backend-contract.md, section 6) needs a matching change
  there."
- `.claude/skills/regression-tests/SKILL.md`: drop the frontend steps (pnpm turbo test, vitest related).
- `README.md`: drop the frontend sections (Vite, pnpm install, port 8080/5173); add a short "Frontend" section
  linking the new repository and section 10's steps.
- `docs/`: update pages that describe the old screens or the frontend workspace.

### 8.7 Check that nothing is left

```bash
git grep -n -e 'apps/web' -e 'packages/' -e pnpm -e turbo -e vite \
  -e ':8080' -e ':5173' -- ':!backend/uv.lock'
```

Only intended mentions may remain (for example the README's link to the new repository). Then `make check`
(lint, mypy, all backend tests) must pass, and `make up` must start db, redis, backend, worker, engine, runtime
and gold-petal, with no frontend container.

---

## 9. Tests the backend work needs

Unit and integration tests, in the backend's usual layout, at least:

- **Strategy list**: every engine's strategies are in `GET /api/v1/strategies` with `engine`; detail has `spec`;
  `gates`, `audit`, `backtests`, `backtests/options` answer 200 for a `gold-petal` and an `xau-replay` strategy.
- **Snapshot**: merging of the three engines (fake adapters); instruments left out when idle; `pointValue` per
  instrument (Gold Petal 1, XAU/USD = the configured USD→INR rate, lots); P&L from the formula in 3.2 equals the
  engine's own unrealised P&L converted to rupees; `feed.status` stale after 5 s without a tick.
- **Close**: whole and part (`BAD_QTY` for 0, for qty ≥ open qty); 202 and `closing` → gone and in `closedToday`
  with `manual`; `close_failed` with a message when the engine refuses; `TRADE_CLOSING` on a second close.
- **Levels**: buy and sell, right and wrong side (codes and messages with the price), snap to tick, history items.
- **Close all**: only that instrument; `pauseStrategies` pauses only the strategies that had trades there, until the
  next session open (and survives a restart).
- **Kill switch**: `confirm` must be exactly `STOP`; all engines closed; all strategies paused for today;
  `kill_switch` reason; audit entry.
- **Idempotency**: same key twice → one action, same answer; no key → 400.
- **Paper only**: no call reaches a broker adapter in live mode.
- **WebSocket**: `live:summary` subscribe gives a snapshot; changes give frames at most 4 per second; `seq` gap →
  `resync` → snapshot; a frame at least every 2 s while trades are open and a market is open.
- **OpenAPI**: the new models and routes are in the exported schema.

## 10. Running both repositories on the Mac

Backend (Live-Trading-Dashboard), once: `make env`, then `make setup` (about 10 minutes: builds, seeds, loads
data). After that: `make up` (start) and `make down` (stop). API on http://localhost:8000, docs at
http://localhost:8000/docs.

Frontend (live-trade-desk-ui), once: `make env`, `make install`. Then either `make dev` (Vite, hot reload) or
`make up` (Docker nginx, `make down` to stop). Open **http://localhost:3000** and choose "Open demo workspace".
Use one of the two at a time: both use port 3000.

The frontend proxies `/api` to the backend: `VITE_BACKEND_URL` (dev, default `http://localhost:8000`) and
`BACKEND_URL` (Docker, default `http://host.docker.internal:8000`) in its `.env`. After `make gen-types` in the
frontend (with `BACKEND_REPO` in its `.env` pointing at this repository) the frontend's API types follow the
backend's OpenAPI schema.
