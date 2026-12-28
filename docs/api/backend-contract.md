# What this app expects from the backend: API contract

Version 5 · 28 December 2026

The backend is the **Live-Trading-Dashboard** repository (github.com/heet2000/Live-Trading-Dashboard). It runs strategies
on paper at live market prices (today one, **Gold Petal Plan B**). This app has five pages: **Live** (home), **Strategies**, **P&L**, **Desk
health** and **Settings**. A change to anything below needs a matching change in the other repository.

---

## 1. How the two talk

This app runs on **http://localhost:3000** (Vite dev server or a Docker nginx container) and reaches the backend only
through **`/api`** on its own origin: both proxy `/api` (REST and WebSocket) to `http://localhost:8000`
(`host.docker.internal:8000` from Docker). The session cookie therefore stays same-origin.

The app never registers or edits a strategy. It shows what the backend sends, lets the owner act on open paper trades
(section 3), and saves the settings (section 5). Times come in UTC (ISO-8601 with `Z`) and are shown in New York time
by default. The app computes no trading numbers of its own, except P&L at a price from `pointValue` (section 3.2),
which it labels "about".

---

## 2. Strategies

| Call | Answer |
|---|---|
| `GET /api/v1/strategies` | `StrategyOut[]`: today one row, Gold Petal Plan B |
| `GET /api/v1/strategies/{id}` | `StrategyOut`; 404 for an unknown id |
| `GET /api/v1/strategies/{id}/rules` | `StrategyRules`: the rules as data; 404 `RULES_NOT_FOUND` for a strategy without them. Without it (also an older backend) the page shows the PDF alone |
| `GET /api/v1/strategies/{id}/rules.pdf` | the owner's rule book, `application/pdf`, exactly as they wrote it |
| `GET /api/v1/strategies/{id}/pnl` | `StrategyPnl`: the result by day and month; 404 for an unknown id |
| `GET /api/v1/strategies/{id}/trades?day&cursor&limit` | `TradePage`: the closed paper trades, a page at a time; 404 for an unknown id |

```json
{
  "strategyId": "gold-petal-plan-b",
  "name": "Gold Petal Plan B",
  "state": "PAPER_TRADING",
  "version": 1,
  "instruments": ["MCX:GOLDPETAL"],
  "timeframe": "1m",
  "updatedAt": "2026-12-26T09:15:00Z"
}
```

`state` is `PAPER_TRADING` or `PAUSED`. The "Open trades" figure counts Live trades (section 3) by `strategyId`, so
`LiveTrade.strategyId` equals this id.

`StrategyRules`: `{"strategyId", "shortName", "version", "rules", "chapters"}`.

- `rules`: `{"name", "longName", "strategyName", "idea", "sides", "opensAt", "summary", "facts", "chapter"}`.
  `strategyName` is the short label of its trades and next entries (section 3.2). `opensAt` is set for a rule that waits
  for a time and not for a price. `summary` (the most important) and `facts` (all) are `[{"label", "text"}]`; every rule
  of a book has the same labels in `facts`.
- `chapters`: `{"number", "title", "page"}`; `page` is the page in the PDF, from 1.

`StrategyPnl`: `{"strategyId", "currency", "total", "months", "days", "rules"}`.

- `total`: `{"pnl", "trades", "won", "lost"}`, in rupees after costs. A trade that made exactly 0 is neither won nor lost.
- `months` (`"month": "2026-12"`) and `days` (`"day": "2026-12-30"`): the same four numbers for each month and day with
  a closed trade, oldest first. A trade counts on the MCX trading date (India) on which it was closed.
- `rules`: `{"month", "strategyName", "pnl", "trades", "won", "lost"}`, one for each rule and month. An older backend
  leaves it out: no "P&L by rule".

`TradePage`: `{"trades", "nextCursor"}`. `limit` is 50 unless given. `day` (`2026-12-30`) gives the trades of one day.
To get older ones, send `nextCursor` back as `cursor`; `null`: that was all. A cursor the backend does not know answers
422 `BAD_CURSOR`. A trade that closes in between moves nothing.

- `trades`: newest first: `{"tradeKey", "day", "instrument", "contract", "strategyName", "side", "qty",
  "unit", "openedAt", "entry", "closedAt", "exit", "reason", "costs", "pnl"}`. `reason` is as in section 3.2. A part
  close is a trade of its own.

---

## 3. Live Trades: REST

Live Trades is the home page: every **open paper trade**, grouped by instrument (one tab per instrument), with
live P&L in rupees. Today that is one instrument, MCX Gold Petal, traded by the parts of Plan B (HAB, MRB, Trend
Trade). The shapes allow more instruments, so the page does not need to change for them.

The frontend types are in `packages/live-stream/src/liveTypes.ts`; they come from the
backend's OpenAPI schema (`make gen-types`) and match this section.

### 3.1 Common rules

- **Base path** `/api/v1/live`. Session cookie auth, like every `/api/v1` route; 401 without a session.
- **Times** UTC, ISO-8601 with `Z`. **Money** in rupees (INR), numbers (not strings). **Prices** in the
  instrument's own currency and decimals.
- **Errors**: FastAPI style with a code: `{"detail": {"code": "STOP_WRONG_SIDE", "message": "…"}}`. The frontend
  shows `message` to the user, so write it in plain words with the numbers (for example "The stop must be below
  9,820 for a buy."). Codes: section 3.9.
- **Idempotency**: every POST and PATCH carries an `Idempotency-Key` header (a UUID, new per user action). A
  repeat with the same key within 24 hours returns the first answer and does nothing again. A missing key: 400
  `IDEMPOTENCY_KEY_REQUIRED`.
- **No such API**: a 404 or 501 *without* a code means an older backend; the page says that it needs a newer backend.
- **Paper only**: every action works on paper positions. Nothing reaches a real broker.

### 3.2 Models

`LiveSnapshot`

| Field | Type | Meaning |
|---|---|---|
| `asOf` | string (UTC) | when the snapshot was built |
| `currency` | `"INR"` | always rupees |
| `feed` | `{status: "live" \| "stale" \| "offline", lastTickAt: string \| null}` | `stale` when no price arrived for 5 s while a market of an open trade is open. `offline` when a trade is open and the engine has been silent for more than 15 s: nothing checks stops and targets, and the page says so |
| `strategiesRunning` | int | strategies in paper trading, for "waiting for a signal" |
| `strategiesPaused` | int | strategies that a person stopped or paused. More than 0: the page offers **Start again**. An older backend leaves it out; the kill switch is then locked, because that backend closes every trade |
| `instruments` | `LiveInstrument[]` | instruments with an open trade, a trade closed today, or a running strategy |

`LiveInstrument`

| Field | Type | Meaning |
|---|---|---|
| `instrumentId` | string | URL-safe id, unique, stable (for example `MCX-GOLDPETAL`) |
| `name` | string | tab name ("Gold Petal") |
| `description` | string | "Gold Petal Jan, MCX" |
| `exchange` | string | "MCX" |
| `unit` | string | unit of `qty`: "g" |
| `priceDecimals` | int | decimals to show |
| `tickSize` | number | smallest price step (stops and targets are snapped to it) |
| `pointValue` | number | **rupees per 1.0 price move per 1 unit of qty** |
| `last` | number | live price |
| `changeToday` | number | price change since the previous session's close |
| `lastPriceAt` | string \| null | time of `last` |
| `bookedToday` | number | rupees booked today in this instrument, after costs |
| `trades` | `LiveTrade[]` | open trades, oldest first |
| `plannedEntries` | `LivePlannedEntry[]` | the next entry of each rule and side, for any strategy: the chart draws a dashed line for each, and a card or a list under the chart says it in words. Sent again with every snapshot, so a new price shows at once. Still there while new trades are held back, then with `heldBack: true`. Empty while the market is closed or the engine is not running. An older backend leaves it out: no lines |
| `entriesNote` | string \| null | a sentence beside the next entries: why they cannot trade now, or why there are none. `null` or left out: nothing to say |
| `heldBack` | string \| null | why no new trade opens in it now; reads well after "because" |
| `contractDaysLeft` | int \| null | trading days until the contract ends, today not counted; 0: today is the last. Left out or `null`: not known |
| `closedToday` | `LiveClosedTrade[]` | trades closed today (India trading day), newest first |

`LivePlannedEntry`: `{strategyId, strategyName, side: "buy" | "sell", price, trigger: "touch" | "candle_close",
candle: string | null, note, heldBack?}`. `buy` opens above `price`, `sell` below it; with `candle_close` a candle of the length
`candle` ("5m") must close beyond it first. `note` says where the price comes from ("Checkpoint 10:30"). A strategy
without a price to wait for sends nothing. `heldBack: true`: the price is only to look at, no new trade may open now;
`entriesNote` gives the reason.

`LiveTrade`

| Field | Type | Meaning |
|---|---|---|
| `tradeKey` | string | opaque, URL-safe, unique, stable for the trade's life (for example `gp-1842`) |
| `strategyId` | string | the strategy's id (section 2) |
| `strategyName` | string | short label for rows and chart lines ("HAB", "MRB", "Trend Trade") |
| `side` | `"buy" \| "sell"` | |
| `qty` | number | units still open |
| `qtyOpened` | number | units at entry |
| `entry` | number | average entry price |
| `stop` | number | current stop |
| `target` | number \| null | null: exits on its stop or an exit signal only |
| `trails` | bool | the stop follows the price. `false` without a target: the page writes "None", else "Trails" |
| `initialRisk` | number | price distance entry → first stop (> 0), for R multiples |
| `openedAt` | string (UTC) | |
| `status` | `"open" \| "closing" \| "close_failed"` | `closing` while a close is in flight |
| `statusMessage` | string \| null | why the last close failed, in plain words |
| `history` | `LiveHistoryItem[]` | oldest first, starting with `opened` |
| `can` | `{close: bool, closePart: bool, editLevels: bool}` | what is allowed now (false hides or disables the button) |

`LiveHistoryItem`: `{at, kind: "opened" | "stop_moved" | "target_set" | "partly_closed", price: number | null,
qty: number | null}`. `price` is the fill (opened, partly_closed) or the new level (stop_moved, target_set;
null = trailing). `qty` is set for opened and partly_closed.

`LiveClosedTrade`: `{tradeKey, strategyName, side, qty, closedAt, reason, pnl}` with
`reason: "target" | "stop" | "trailing_stop" | "manual" | "kill_switch" | "time" | "other"` and `pnl` the rupees
booked by that exit **after costs**.

**P&L the frontend shows** (gross, before costs, labelled "about" where it is an estimate):
`(price − entry) × (+1 buy, −1 sell) × qty × pointValue`, rounded to whole rupees. For MCX Gold Petal
`pointValue` is 1: rupees per ₹1 move per 1 g.

### 3.3 `GET /api/v1/live` → `LiveSnapshot`

The first paint of the page. Instruments with no open trade, no trade closed today and no running strategy are
left out. 200 always when signed in (when the engine is down there are simply no trades).

### 3.4 `POST /api/v1/live/trades/{tradeKey}/close`

Body `{"qty": number | null}`: `null` closes the whole trade; a number closes that many units
(1 ≤ qty < trade.qty; else 422 `BAD_QTY`). Closes at market.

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

Body `{"pauseStrategies": boolean}`. Closes every open trade of that instrument at market.
`pauseStrategies: true` also pauses, **for the rest of today's trading day** (India time), every strategy that has
a trade in it: no new entries until the next session opens, then they resume by themselves. Write the pause in the
audit trail with reason "paused for today from Live trades".

Answer 202 `{"accepted": [tradeKeys…]}`. Errors: 404 `INSTRUMENT_NOT_FOUND`, 503 `ENGINE_OFFLINE`.

### 3.7 `POST /api/v1/live/kill-switch`

Body `{"confirm": "STOP", "closeTrades": boolean, "untilResumed": boolean}` (`confirm` exactly; else 422
`CONFIRM_REQUIRED`). No strategy opens a new trade from then on.

- `closeTrades: true` closes **every** open trade at market, with `reason: "kill_switch"`; `false` keeps them, and the
  engine goes on checking their stops.
- `untilResumed: true` lasts until a person starts trading again; `false` ends with today's trading day.
- Left out, both are as before: trades close, for today. This app always sends both, with `untilResumed: true`.

Answer 202 `{"accepted": [tradeKeys…]}`: the trades that are closing. It is in the audit trail.

`POST /api/v1/live/resume` (no body) starts every stopped strategy again, on paper. Answer `{"strategies": [strategyIds…]}`, those that were stopped.

### 3.8 `GET /api/v1/live/trades/{tradeKey}/prices?points=60` → `{"points": [{"t": string, "p": number}]}`

The instrument's price since the trade opened, at most `points` evenly spaced samples (1 ≤ points ≤ 500), oldest
first, the last one ≈ the live price. For the small chart in the trade's side panel. 404 `TRADE_NOT_FOUND`. Without a
history the answer is `{"points": []}`: the chart then shows only the level lines.

### 3.9 Error codes

| Code | HTTP | When |
|---|---|---|
| `IDEMPOTENCY_KEY_REQUIRED` | 400 | POST/PATCH without the header |
| `TRADE_NOT_FOUND` | 404 | unknown or already closed `tradeKey` |
| `INSTRUMENT_NOT_FOUND` | 404 | unknown `instrumentId` |
| `TRADE_CLOSING` | 409 | a close is in flight |
| `NOT_ALLOWED` | 409 | not allowed now (`can.*` false) |
| `STOP_WRONG_SIDE` | 422 | stop on the wrong side of the live price |
| `TARGET_WRONG_SIDE` | 422 | target on the wrong side of the live price |
| `BAD_QTY` | 422 | part close quantity out of range |
| `CONFIRM_REQUIRED` | 422 | kill switch without `"STOP"` |
| `ENGINE_OFFLINE` | 503 | the trading engine is not running |

---

## 4. Live Trades: WebSocket channels `live:summary` and `ticks:<instrumentId>`

On the desk's one socket, **`/api/v1/ws`** (messages: `subscribe`, `unsubscribe`, `resync`, `ping`; frames
`{ch, seq, type, at, data}`; msgpack by default, JSON with `?codec=json`).

The client sends `{"op": "ping", "t": <its time in ms>}` every 10 s. The answer is
`{"type": "pong", "t": <the same number>, "at": <server time in ms>}`; the client works out the latency from it.

### 4.1 `live:summary`

- On subscribe: a `snapshot` frame with the whole `LiveSnapshot` (same as `GET /api/v1/live`).
- Then frames carry the **whole `LiveSnapshot` every time** (`type` may be `snapshot` or `delta`; the frontend
  replaces its copy either way), at most **4 per second**, and only when something changed (price, trade, status).
  `seq` goes up by one per frame; after a gap the client sends `resync` and expects a `snapshot`.
- With open trades and a market open, send at least one frame every 2 s (the backend sends every 1.75 s). A closed
  market or a page without open trades may stay quiet. The frontend shows "Prices stopped" only when `feed.status`
  is `stale` or `offline`, the socket is reconnecting or offline, or nothing at all, not even a heartbeat (`hb`, sent after 10
  quiet seconds), came for 25 s.

### 4.2 `ticks:<instrumentId>`

One channel for each instrument of section 7, e.g. `ticks:MCX-GOLDPETAL` or `ticks:NSE-NIFTY50-INDEX`. The page
subscribes to those with an open tab. Every update the broker sends for it, passed on the moment it comes. None is skipped or merged, unlike
`live:summary`, which keeps only the newest price.

- `data` of every frame: `{"instrumentId": "MCX-GOLDPETAL", "ticks": [tick, ...]}`, oldest first.
- On subscribe (and `resync`): a `snapshot` with the last 200 trades, `[]` when there are none. Then `delta` frames
  with the ticks since the frame before, usually one; a slow browser gets more in one frame.
- `marketOpen` of a tick: `false` when its exchange is closed and the broker sent the last value again. The page then says
  "Market closed", keeps the price on top, and puts the tick into no candle. Left out: open.
- `tick`: `{"id", "at", "time", "price", "qty", "volume", "bid", "ask", "marketOpen"}`. `id` only goes up; a tick can come twice (after a
  reconnect), the frontend drops the second by `id`. `at` is when it reached the desk, in ms since 1970 UTC;
  `time` is the exchange's time of the trade in epoch **seconds**: it decides the candle. `qty` is
  the quantity traded since the update before, `0` when only the bid or the ask changed. `volume` (today), `bid` and
  `ask` can be `null`. An index has `volume: null` and `qty: 0` in every tick: each one is a new value.
- `depth` is in a frame when the bids or the asks changed (then `ticks` may be `[]`), and in the `snapshot` when the
  backend knows them: `{"at", "bids": [{"price", "qty", "orders"}, ...], "asks": [...]}`, the best price first, always
  **all** levels, so the newest replaces the one before. At most 5 on each side. `orders` can be `null`. An index and an older backend send none.
- The frontend shows the price and the P&L at the newest tick. Trades still open and close on `live:summary`.
- A backend without this channel answers `BAD_CHANNEL`; the page then works with `live:summary` alone.

---

## 5. Settings

`GET /api/settings` and `PUT /api/settings` use the same body:

```json
{
  "display": {"timezone": "America/New_York", "theme": "system"},
  "alerts": {"telegram": false, "telegram_fills": true, "telegram_stops": true, "telegram_limits": true}
}
```

---

## 6. Every endpoint this app calls

- Sign-in: `POST /api/auth/login`, `/api/auth/demo`, `/api/auth/forgot`, `/api/auth/logout`, `GET /api/auth/me`,
  `GET /api/auth/options`.
- Live: `GET /api/v1/live`, `POST /api/v1/live/trades/{tradeKey}/close`, `PATCH /api/v1/live/trades/{tradeKey}/levels`,
  `GET /api/v1/live/trades/{tradeKey}/prices`, `POST /api/v1/live/instruments/{instrumentId}/close-all`,
  `POST /api/v1/live/kill-switch`, `POST /api/v1/live/resume`, WebSocket `/api/v1/ws`.
- Charts: `GET /api/v1/charts`, `GET /api/v1/charts/{instrumentId}/candles`.
- Drawings: `GET /api/v1/drawings`, `PUT /api/v1/drawings/{instrumentId}`.
- Strategies: `GET /api/v1/strategies`, `/api/v1/strategies/{id}`, `/api/v1/strategies/{id}/rules`,
  `/api/v1/strategies/{id}/rules.pdf`,
  `/api/v1/strategies/{id}/pnl`, `/api/v1/strategies/{id}/trades`.
- The desk: `GET /api/v1/health`, `GET /api/v1/activity/day`, `GET` and `PUT /api/v1/risk`.
- Settings: `GET` and `PUT /api/settings`.
- The broker (in Settings; today FYERS): `GET /api/v1/fyers`, `PUT /api/v1/fyers/config`, `POST /api/v1/fyers/login`,
  `POST` and `DELETE /api/v1/fyers/token`, `GET /api/v1/fyers/datasets`, `GET /api/v1/fyers/gaps`, `PUT /api/v1/fyers/sync-options`,
  `POST /api/v1/fyers/sync`.

The broker sends the browser back to `/api/v1/fyers/callback` on this app's address.

`make gen-types` runs `cd $BACKEND_REPO/backend && uv run python -m app.scripts.export_openapi openapi.json` and
generates the types from the result.

---

## 7. Charts

### 7.1 `GET /api/v1/charts`

Every instrument with candles: `[{"instrumentId", "name", "description", "exchange", "priceDecimals", "lastDay",
"last", "prevClose"}]`. `lastDay` (date in India), `last` and `prevClose` (the close of the day before) can be `null`.
They fill the "Open a tab" window; an instrument in no `live:summary` frame gets a tab with its chart and no trades.

### 7.2 `GET /api/v1/charts/{instrumentId}/candles?timeframe=5m&before=<epoch s>&limit=500`

`timeframe`: `1m 2m 3m 5m 10m 15m 30m 1h 2h 3h 4h 1d 1w 1mo`. Without `before` the newest candles, else those that start
before it. `limit` is 1 to 2000. An unknown instrument answers 404 `INSTRUMENT_NOT_FOUND`.

`{"instrumentId", "timeframe", "candles": [[t, open, high, low, close, volume], ...], "more", "sessionOpen", "current"}`

- `candles`: oldest first. `t` is the start in epoch seconds; for `1d`, `1w` and `1mo` midnight UTC of the first
  trading date. The last one can still be running.
- `more`: there are older ones. The page asks for them when the user scrolls near the first.
- `sessionOpen`: the minute of the day in India from which intraday candles are counted. The page puts each tick into
  its candle with it, by the same rule as the backend (`apps/web/src/features/live/candles.ts`).
- `current`: `false` when the broker could not be asked (no login today): the candles end at the last download, and the
  page says so.

While ticks come, the page asks for the newest candles again once a minute.

### 7.3 `GET /api/v1/drawings` and `PUT /api/v1/drawings/{instrumentId}`

What the user drew, kept in their account. The browser keeps its own copy too, and that one is on the chart; the app
compares both at sign-in, when its tab is shown again and a second after a drawing (`drawingSync.ts`).

- `GET`: `[{"instrumentId", "version", "items": [{"id", "tool", "points": [{"time", "price"}], "colour", "text"?}]}]`.
  An instrument whose drawings were all removed keeps its row with `items: []`.
- `PUT` with `{"version", "items"}` replaces the drawings of one instrument and answers its new row. `version` is the one
  the list was made from, `0` when there was no row. 409 `DRAWINGS_CHANGED` when another device saved meanwhile: the app
  reads again, merges by drawing and saves again. 404 `INSTRUMENT_NOT_FOUND`; 422 above 500 drawings or 20,000 points.
- A backend without these two answers 404: the drawings then stay in the browser.

---

## 8. Desk health and activity

### 8.1 `GET /api/v1/health`

`{"status", "checkedAt", "parts", "numbers", "priceFeed"}`. Asked every 10 seconds while the page is open.

- `parts`: `[{"key", "name", "status", "message", "lastSeen"}]`. `status` is `ok`, `warning` or `down`; the page shows
  `name` and `message` as they come. `lastSeen` can be `null`.
- `numbers`: `requests`, `failedRequests`, `requestP95Ms`, `queryP95Ms`, `openPages`, `engineStepMs`, `lastPriceAgeS`,
  `pricesWaiting`, `jobsWaiting`, `jobsGivenUp`, `oldestJobS`, `alertsLost`, `taskRestarts`. `null`: not known, shown
  as a dash.
- `priceFeed`: `{"opensAt", "closesAt", "drops", "staleAfterS"}`: the trading day (both times `null` on a day without
  trading) and the moments today at which live prices stopped, oldest first. `null` or left out: not known, no time line.

### 8.2 `GET /api/v1/fyers/gaps`

`[{"name", "description", "first", "last", "missing", "missingCount", "early", "earlyCount"}]`, one row for each index and
commodity with a price file. `missing` and `early` are the newest days, oldest first; the counts are of all.

### 8.3 `GET /api/v1/activity/day?day=2026-12-28&who=everyone`

`{"day", "previousDay", "groups": [{"kind", "message", "actor", "count", "times"}]}`. Without `day`: today in India.
The same thing by the same person is one group; `times` are its newest moments, newest first, and `count` is all of
them. `previousDay` is the newest earlier day with something in it, or `null`. `who`: `everyone`, `people` or `rules`.
`actor` is the email of the person who did it, `null` when the rules did.

---

## 9. Risk limits: `GET` and `PUT /api/v1/risk`

`{"dailyLossPercent", "maxDrawdownPercent", "maxOpenTrades", "trendRiskPercent", "account"}`. Percent, not fractions;
`null`: the limit is off. `PUT` sets all four at once and also takes `countDrawdownAfresh`.

`account`: `{"value", "lostToday", "lostTodayPercent", "drawdown", "drawdownPercent", "openTrades", "heldBack",
"engineRunning"}`, or `null` before the engine ran for the first time. `heldBack` says why no new trade may open now.

---

## 10. Sign-in page: `GET /api/auth/options`

`{"demo": true}`. `false`: the page has no **Open demo workspace** button. A backend without this address (404) always
has the demo. After too many wrong passwords `POST /api/auth/login` answers 429 `TOO_MANY_TRIES`; the page shows its
message.
