# Backend changes the new frontend needs

27 December 2026 · for the **Live-Trading-Dashboard** repository (github.com/heet2000/Live-Trading-Dashboard)

Hand this document to Claude Code opened in the backend repository. It lists only what the frontend
(**live-trade-desk-ui**) needs for its current behaviour. Everything here was checked against the backend's code and
its running API on 27 December 2026; nothing is assumed.

Follow the backend repository's own CLAUDE.md: paper trading only, no secrets in code or Git, every feature with its
tests, regression tests before every commit, its own branch, and ask before opening a pull request.

---

## Summary

| # | Change | Needed? | Why |
|---|---|---|---|
| 1 | `GET /api/v1/strategies/{id}/rules.pdf` | **Yes** | The Strategies page shows each strategy's rules as a PDF. The route does not exist yet. |
| 2 | Owner steps outside the code | Yes, by hand | An old container is still running; the FYERS app must point at port 3000. |
| – | Anything else | No | Every other call of the frontend is answered today (see "Checked, no change needed"). |

---

## 1. The rules PDF of a strategy

### Why

The owner decided on 27 December 2026 that the frontend no longer has per-strategy sub-pages (engine tab, live
chart, lifecycle and gates, backtests per strategy) and no longer renders the rules from `RegistryDetail.spec`
section by section. Instead:

1. **Strategies** in the left rail shows one banner per registered strategy (`GET /api/v1/strategies`).
2. A click on a banner opens `/strategies/{id}`. That page shows the name, state, version, engine, instruments and
   timeframe (`GET /api/v1/strategies/{id}`) and **the strategy's rules as a PDF**, embedded in the page, with "Open
   the PDF" and "Save the PDF" links.

The PDF is one document the owner can read, print and keep, and it reads the same for every engine (runtime, Gold
Petal, XAU/USD replay). Today the frontend calls the route and gets `404 {"detail": "Not Found"}`, so every strategy
page says "The rules PDF is not available yet".

### Use case in the frontend

| The owner does | The frontend calls | And shows |
|---|---|---|
| Opens Strategies | `GET /api/v1/strategies` | a banner per strategy |
| Clicks a banner | `GET /api/v1/strategies/{id}` and `GET /api/v1/strategies/{id}/rules.pdf` | the header, then the PDF in the page |
| Clicks "Save the PDF" | nothing new (the file is already loaded) | saves it as `{id}-v{version}-rules.pdf` |

The frontend reads the answer as bytes with the session cookie (`fetch`, `credentials: 'include'`), makes an
object URL and shows it in an `<iframe>`. How it treats each answer:

| Answer | The page shows |
|---|---|
| 200 `application/pdf` | the PDF |
| 404 or 501 **without** an error code (route missing) | "The rules PDF is not available yet. This backend version has no rules PDF API." |
| any error **with** a code, `{"detail": {"code", "message"}}` | the `message`, and "Try again" |

### The contract

`GET /api/v1/strategies/{strategy_id}/rules.pdf`

- **Sign-in:** required, as on the other registry routes (`_user: UserDep`); 401 without a session.
- **Version:** the strategy's current version (the one `GET /api/v1/strategies/{id}` reports). The frontend sends
  no version parameter.
- **200:** the PDF bytes. Headers:
  - `Content-Type: application/pdf`
  - `Content-Disposition: inline; filename="{strategy_id}-v{version}-rules.pdf"` (`inline`, so the browser shows
    it in the page; the existing backtest `report.pdf` uses `attachment`, which is right for a download but not
    here)
- **Errors** in the Live API's coded shape, `{"detail": {"code": "...", "message": "..."}}`, because the frontend
  shows the message only when there is a code:

| HTTP | `code` | When | Example `message` |
|---|---|---|---|
| 404 | `STRATEGY_NOT_FOUND` | no strategy with this id | "There is no strategy gold-x." |
| 404 | `RULES_NOT_FOUND` | the version has neither a stored source PDF nor a spec | "This strategy has no rules to show." |

- **OpenAPI:** declare the route with `response_class=Response` and a `200` response of media type
  `application/pdf`, plus the error model, so the frontend's `make gen-types` sees it.

### What goes in the PDF

1. **If the current version has a stored source PDF** (`strategy_versions.source_pdf_key`, set when a strategy was
   imported from a PDF): serve that file from the object store (`FolderStore(settings.object_store_dir)`,
   `app/core/objects.py`) unchanged. It is the owner's own rules document.
2. **Otherwise, render the version's `spec`** (the stored `StrategySpec` v1) with **reportlab**, which the backend
   already uses for the backtest report (`app/lab/report_pdf.py`). Write it as sent, in plain words, with the real
   numbers; compute and invent nothing:
   - a header: name, id, version, engine, state, instruments, timeframe, code module, and when the version was
     confirmed;
   - the description;
   - one section per part of the spec that is present, in this order: Sessions, Indicators, Entry rules, Exits,
     Position size, Limits, Execution, Code. Each entry's `when` text in full, with its numbers (times, multiples,
     limits). Leave out a part the spec does not have, without an empty heading;
   - a footer on every page: "Paper trading only", the strategy id and version, and the page number.
   - Long texts must wrap inside the page: nothing may be cut off at the right edge.

Checked on 27 December 2026: all three registered strategies (`gold-dual-regime`, `xau-ema-trend-15m`,
`gold-petal-plan-b`) have a spec with name, description, instruments, timeframe, sessions, indicators, entries,
exits and sizing, and a code module. None has a source PDF the API exposes, so today all three are rendered from
their spec.

### Where

- The route: `app/api/v1_registry.py`, next to the other `/strategies/{strategy_id}` routes.
- The rendering: a new module (for example `app/registry/rules_pdf.py`) in the style of `app/lab/report_pdf.py`.

### Tests (in the same change)

1. Each engine: `rules.pdf` of `gold-dual-regime`, `xau-ema-trend-15m` and `gold-petal-plan-b` answers 200, the body
   starts with `%PDF-`, and the headers are as above (`inline`, the file name with the version).
2. The text of the rendered PDF holds the strategy's name, its version and the `when` text of its first entry
   rule (read it back, for example with `pypdf`).
3. A version with a stored source PDF returns exactly those bytes.
4. Unknown id: 404 with `code` `STRATEGY_NOT_FOUND`.
5. A version without spec and without source PDF: 404 with `code` `RULES_NOT_FOUND`.
6. Signed out: 401.
7. A very long `when` text wraps (no line wider than the page).
8. The OpenAPI schema lists the route with `application/pdf`.

### Done when

- The tests above pass, with the backend's regression tests.
- `curl -b <session cookie> http://localhost:8000/api/v1/strategies/gold-petal-plan-b/rules.pdf -o r.pdf` gives a
  PDF that opens and shows the Plan B rules in full.
- In the frontend (http://localhost:3000/strategies, then a banner), the PDF shows in the page for every strategy.

---

## 2. Owner steps outside the code

These are settings and containers, not code. The owner does them by hand.

1. **Stop the old frontend container.** The backend repository removed the old frontend ("Remove frontend", #8),
   but its container from before is still running: `xauusd-desk-frontend-1` on port 8080. Stop and remove it:
   `docker stop xauusd-desk-frontend-1 && docker rm xauusd-desk-frontend-1`.
2. **FYERS redirect URL.** The frontend offers `http://localhost:3000/api/v1/fyers/callback` as the redirect URL
   (Settings → Market data · FYERS); the backend serves that callback (`app/api/v1_fyers.py`) through the
   frontend's `/api` proxy. In the FYERS app at myapi.fyers.in, set the same redirect URL. If the app still points at
   the old frontend (port 8080), sign-in with FYERS will not come back to the desk.
3. **CORS.** The backend's default `cors_origins` is `["http://localhost:3000"]` (`app/core/config.py`). The
   frontend does not need CORS (it calls the backend through its own `/api` proxy). If the backend's `.env` sets
   `CORS_ORIGINS`, keep `http://localhost:3000` in it for tools that call the backend directly.

---

## Checked, no change needed

- **Every other call of the frontend exists in the backend.** All 98 routes of the backend's OpenAPI schema were
  compared with every API path in the frontend's code. The only path missing is `rules.pdf` (section 1). The two
  WebSockets the frontend opens, `/api/v1/ws` and `/api/ws/stream`, exist (`app/api/v1_desk.py`, `app/api/bff.py`).
- **Live Trades** (`/api/v1/live`, its actions and the `live:summary` channel) works as the frontend expects,
  including the error codes and the keep-alive frames (every 1.75 s while a trade and its market are open).
- **Pause "for today":** the frontend shows no Resume button, so it does not need the end of a pause in the API.
- **Unknown strategy in `GET /api/v1/strategies/{id}`:** answers 404 without a code
  (`{"detail": "strategy 'x' not found"}`); the frontend shows "No such strategy" for any 404 there, so this can
  stay as it is.

### For information: routes the frontend no longer calls

No change is asked for. The frontend stopped calling these when the per-strategy pages, the old dashboard and the
Gold Petal page were removed. Check for other callers (scripts, tests, the worker) before removing any of them.

- Old dashboard and replay strategies: `/api/bff/dashboard`, `/api/market/candles`, `/api/strategies`,
  `/api/strategies/{id}`, `/deploy`, `/duplicate`, `/presets`, `/api/paper/account`, `/api/paper/positions`.
- Gold Petal page: `/api/v1/gold-petal/snapshot`, `/trades`, `/events`, `/performance`, `/pause`, and its WebSocket
  `/api/v1/gold-petal/live`.
- Per-strategy pages: `/api/v1/strategies/{id}/audit`, `/gates`, `/gates/settings`, `/approval`, `/transitions`,
  `/versions`, `/versions/{v}`, `/kill-switch`, `/paper`, `/live`, `/orders`, `/positions`, `/trades`,
  `/backtests` (and its options, runs, trades, `report.pdf`, suggestions), and `/api/v1/bff/strategies/{id}/tab`.
- Strategy import: `/api/v1/spec-imports` and its sub-routes.
- Others: `/api/v1/terminal`, `/api/v1/terminal/flatten-all`, `/api/v1/bff/terminal`, the WebSocket
  `/api/v1/ws/terminal`, `/api/v1/deployments`,
  `/api/v1/calendars` (and holidays), `/api/v1/instruments/{id}` (and `/quality`), `/api/v1/journal/entries`,
  `/api/v1/journal/stats`, `/api/journal/trades/{id}`, `/api/v1/me/layout`. (`/api/health` and
  `/api/health/ready` are for Docker and monitoring, not the frontend.)
