# Live Trade Desk UI

The frontend of the XAU/USD and MCX paper trading desk: Live trades, Strategies, Backtests, Journal, Markets, Risk
and Settings. **Paper trading only.**

The backend (FastAPI, WebSocket, database, engines, Docker stack) is the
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
make setup      # builds, starts, seeds and loads all data (about 10 minutes, first time only)
```

Check it: open http://localhost:8000/docs, or run `curl http://localhost:8000/api/health`.

### 2. Frontend (terminal 2)

```bash
git clone https://github.com/heet2000/live-trade-desk-ui.git Livw-trade-desk-ui
cd Livw-trade-desk-ui
make env        # creates .env from .env.example
make install    # installs the pnpm workspace
make dev        # Vite dev server with hot reload
```

Open **http://localhost:3000** and choose **Open demo workspace** (or sign in).

## Step by step: every day

| | Start | Stop |
|---|---|---|
| Backend | `cd "live trading dashboard" && make up` | `make down` (data is kept) |
| Frontend, for development | `cd Livw-trade-desk-ui && make dev` | Ctrl+C |
| Frontend, in Docker | `cd Livw-trade-desk-ui && make up` | `make down` |

Use **either** `make dev` **or** `make up` for the frontend: both use port 3000. Start the backend first.

## Settings (`.env`)

| Setting | Default | Meaning |
|---|---|---|
| `WEB_PORT` | `3000` | port of the frontend |
| `VITE_BACKEND_URL` | `http://localhost:8000` | backend, as `make dev` sees it |
| `BACKEND_URL` | `http://host.docker.internal:8000` | backend, as the Docker container sees it |
| `BACKEND_REPO` | `../live trading dashboard` | backend folder, for `make gen-types` |

`.env` is never committed; only `.env.example` is.

## Commands

`make help` lists them all. The main ones:

| Command | What it does |
|---|---|
| `make check` | lint, type check, unit and component tests (what CI runs, apart from the build) |
| `make test` | unit and component tests (Vitest) |
| `make e2e-mocked` | Playwright tests that answer the API themselves (needs `make dev` or `make up`) |
| `make e2e` | Playwright tests against the real backend (needs both running) |
| `make gen-types` | regenerate the API types from the backend's OpenAPI schema |

## When something does not work

- **The page says "Live Trades is not available yet"**: the backend is older than this app and has no Live Trades
  API (`GET /api/v1/live` answers 404). Update the backend repository, then restart it (`make up` in the backend
  folder).
- **A strategy says "The rules PDF is not available yet"**: the backend has no rules PDF API yet
  (`GET /api/v1/strategies/{id}/rules.pdf`). It is the open item in
  [docs/api/backend-changes.md](docs/api/backend-changes.md).
- **Sign-in fails or every page shows an error**: the backend is not running. Run `make up` in the backend folder,
  then check http://localhost:8000/docs.
- **Port 3000 is in use**: stop the other frontend (`make down`, or Ctrl+C on `make dev`), or set `WEB_PORT` in
  `.env`.
- **"Prices stopped" on Live**: the backend says the feed is stale, the socket is reconnecting, or nothing came over
  the socket for 25 seconds. The WebSocket is proxied by Vite (`make dev`) and by nginx (`make up`); check the
  backend's logs with `docker compose logs -f backend` in the backend folder.
- **Prices do not move, without that bar**: a market that is closed, or a replay that reached the end of its data,
  sends no new prices. That is not an error. Load newer candles in the backend to move the replay on.

## The backend's work for this app

The backend built the Live Trades API and its WebSocket channel on 27 December 2026
([docs/api/backend-contract.md](docs/api/backend-contract.md) says what this app expects, and what differs).
One item is still open: the rules PDF of each strategy. [docs/api/backend-changes.md](docs/api/backend-changes.md)
(PDF next to it) lists it with its reason and use case, and is written so it can be handed to the backend
repository as it is.

## Layout

pnpm + Turborepo workspace: `apps/web` (React, TypeScript, Vite, TanStack Query, React Router) and the packages
`ui-kit` (design tokens, components), `charts`, `api-client` (OpenAPI types), `live-stream` (WebSockets),
`strategy-spec` and `config`. Design: [docs/design/](docs/design/). Rules for contributors and Claude Code:
[CLAUDE.md](CLAUDE.md).
