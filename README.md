# Live Trade Desk UI

The frontend of a trading desk that runs strategies on paper, at live market prices. **Paper trading only.** It works
on a desktop, a tablet and a phone, in light and dark.

| Page | What it shows |
|---|---|
| **Live** | the open P&L, a live chart, the best 5 bids and asks, the open trades and the next entries; one tab for each instrument |
| **Strategies** | a card for each strategy, which opens to its rules; a page with all rules in one minute, and the rule book as a PDF |
| **P&L** | the return curve, a calendar, the result of each rule and the trade history |
| **Desk health** | whether every part works, when the price feed dropped, what happened today and who did it, missing days |
| **Settings** | risk limits, the broker login, the price history, the display and the alerts; every change is saved at once |

On Live:

- **Next entries**: the price at which a rule buys or sells next is a line on the chart and a card under it. It moves when
  the backend moves it, for every strategy. While new trades are held back, a message says why.
- **Open trades**: a click on one opens its details, to change its stop and target or to close it, whole or in part. To close
  all trades of an instrument, open the menu of its tab.
- **Drawings** are saved in your account, per instrument, so they are on every device. The browser keeps a copy, so
  drawing also works while the backend is away. The tools are on desktop and tablet.
- **Zoom the prices** with the wheel on the price axis; a double click there fits them again. **Reset view** (behind the
  dots) goes back to the newest candles.
- **Market closed**: after the close of its exchange an instrument is not shown as live, also when the broker sends its
  last price again.

On every page:

- **Kill switch**: hold it for two seconds, and no strategy opens a new trade until you press **Start again**. You choose
  whether the open trades stay, with their stops, or close at the market price.
- The page says when prices stopped, the connection is lost or the engine does not run. A request that gets no answer
  ends after 30 seconds.

**Risk limits** (in Settings) are a daily loss limit, a drawdown limit, the most open trades and the most a trend trade
may lose. All are off until you set one, and they only stop new trades.

Pages are built from the shared components in `packages/ui-kit`; sizes and colours are variables in its `theme.css`.

The backend (FastAPI, WebSocket, database, trading engine, Docker stack) is the
[Live-Trading-Dashboard](https://github.com/heet2000/Live-Trading-Dashboard) repository. This app only talks to
it through `/api`, which it proxies to the backend.

| | Repository | Address |
|---|---|---|
| Backend | Live-Trading-Dashboard | http://localhost:8000 (API docs at /docs) |
| Frontend | live-trade-desk-ui (this one) | http://localhost:3000 |

## What you need on the Mac

- Docker Desktop, running
- Node.js 24 (`node -v`) and pnpm 12 (`corepack enable`, or use `npx -y pnpm@12.30.1` in place of `pnpm`)
- `make` and `git` (Xcode command line tools: `xcode-select --install`)
- For the backend: `uv` (only for running backend tests outside Docker and for `make gen-types`)

## Step by step: first time

### 1. Backend (terminal 1)

```bash
git clone https://github.com/heet2000/Live-Trading-Dashboard.git "live trading dashboard"
cd "live trading dashboard"
make env        # creates .env with random secrets (keeps an existing .env)
```

Open `.env` and make sure the frontend's address is allowed:

```
CORS_ORIGINS=http://localhost:3000
```

Then:

```bash
make setup      # first time only: builds, prepares the database, starts everything
```

Check it: open http://localhost:8000/docs, or run `curl http://localhost:8000/api/health`.

### 2. Frontend (terminal 2)

```bash
git clone https://github.com/heet2000/live-trade-desk-ui.git live-trade-desk-ui
cd live-trade-desk-ui
make env        # creates .env from .env.example
make install    # installs the pnpm workspace
make dev        # Vite dev server with hot reload
```

Open **http://localhost:3000** and choose **Open demo workspace**. To sign in with your own email and password,
run `make login` in the backend folder first.

## Step by step: every day

| | Start | Stop |
|---|---|---|
| Backend | `cd "live trading dashboard" && make up` | `make down` (data is kept) |
| Frontend, for development | `cd live-trade-desk-ui && make dev` | Ctrl+C |
| Frontend, in Docker | `cd live-trade-desk-ui && make up` | `make down` |

To serve the desk over HTTPS, put the certificate's folder in `TLS_CERTIFICATE_DIR` and run `make up-https`. In the backend's
`.env` set `COOKIE_SECURE=true` and the address in `CORS_ORIGINS`; `APP_ENV=prod` refuses to start without them.

Use **either** `make dev` **or** `make up` for the frontend: both use port 3000. Start the backend first.

## Settings (`.env`)

| Setting | Default | Meaning |
|---|---|---|
| `WEB_PORT` | `3000` | port of the frontend |
| `VITE_BACKEND_URL` | `http://localhost:8000` | backend, as `make dev` sees it |
| `BACKEND_URL` | `http://host.docker.internal:8000` | backend, as the Docker container sees it |
| `BACKEND_REPO` | `../Live-trade-desk-BE` | backend folder, for `make gen-types` |
| `TLS_CERTIFICATE_DIR` | none | folder with `fullchain.pem` and `privkey.pem`, for `make up-https` |
| `HTTPS_ADDRESS` | `127.0.0.1` | `0.0.0.0` lets other devices reach the desk |
| `HTTPS_PORT` | `443` | port of HTTPS |

`.env` is never committed; only `.env.example` is.

## Commands

`make help` lists them all. The main ones:

| Command | What it does |
|---|---|
| `make check` | lint, type check, unit and component tests (what CI runs, apart from the coverage check and the builds) |
| `make test` | unit and component tests (Vitest) |
| `make coverage-changed` | CI's check that at least 80 % of the changed lines are tested (commit first) |
| `make e2e-install` | download the browser for the Playwright tests (once) |
| `make e2e-mocked` | Playwright tests that answer the API themselves (needs `make dev` or `make up`) |
| `make e2e` | Playwright tests against the real backend (needs both running) |
| `make gen-types` | regenerate the API types from the backend's OpenAPI schema |

## When something does not work

- **The page says "Live trades need a newer backend"**: the backend is older than this app and has no Live Trades
  API (`GET /api/v1/live` answers 404). Update the backend repository, then restart it (`make up` in the backend
  folder).
- **The kill switch is locked and says that it needs a newer backend**: an older one would close every open trade, also
  when you choose to keep them. Update the backend the same way.
- **The strategy says "The rules PDF needs a newer backend"**: the backend is older than this app. Update it the same
  way.
- **Sign-in fails or every page shows an error**: the backend is not running. Run `make up` in the backend folder,
  then check http://localhost:8000/docs.
- **"Wrong email or password"**: run `make login` in the backend folder and choose a new one.
- **Port 3000 is in use**: stop the other frontend (`make down`, or Ctrl+C on `make dev`), or set `WEB_PORT` in
  `.env`.
- **"Prices stopped" on Live**: the backend says the feed is stale, the socket is reconnecting, or nothing came over
  the socket for 25 seconds. The WebSocket is proxied by Vite (`make dev`) and by nginx (`make up`); check the
  backend's logs with `make logs` in the backend folder.
- **"The trading engine is not running" on Live**: the web part of the backend answers, its engine does not. Nothing
  checks stops and targets until it is back; then it goes through the candles it missed. In the backend folder:
  `make ps`, then `make up`.
- **Prices do not move, without that bar**: the market is closed, or today's broker login is missing
  (Settings, Broker login).

What this app expects from the backend: [docs/api/backend-contract.md](docs/api/backend-contract.md).

## Layout

pnpm + Turborepo workspace: `apps/web` (React, TypeScript, Vite, TanStack Query, React Router) and the packages
`ui-kit` (design tokens, components), `api-client` (OpenAPI types), `live-stream` (WebSocket) and `config`. Design: [docs/design/](docs/design/). Rules for contributors and Claude Code:
[CLAUDE.md](CLAUDE.md).
