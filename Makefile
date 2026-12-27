# Live Trade Desk UI: one command per common task. Run `make help`.
# The backend lives in the Live-Trading-Dashboard repository; start it there first (`make up`).
SHELL := /bin/bash
# pnpm as pinned in package.json; works without a global install (npx fetches it once).
PNPM := $(shell command -v pnpm >/dev/null 2>&1 && echo pnpm || echo npx -y pnpm@12.30.1)
COMPOSE := docker compose --env-file .env
-include .env
BACKEND_REPO ?= ../live trading dashboard
# The Vite dev server reads these from the environment (vite.config.ts).
export VITE_BACKEND_URL WEB_PORT
export TURBO_TELEMETRY_DISABLED := 1

.DEFAULT_GOAL := help
.PHONY: help env install dev build preview up down restart logs ps test test-coverage coverage-changed e2e e2e-mocked e2e-install \
        lint typecheck fmt check gen-types hooks clean

help: ## Show this help
	@grep -E '^[a-zA-Z0-9_-]+:.*?## ' $(MAKEFILE_LIST) | awk 'BEGIN {FS = ":.*?## "}; {printf "  \033[36m%-14s\033[0m %s\n", $$1, $$2}'

env: ## Create .env from .env.example (keeps an existing .env)
	@if [ -f .env ]; then echo ".env already exists, leaving it alone"; else cp .env.example .env && echo "Created .env"; fi

install: ## Install the workspace (pnpm); run once and after each pull that changes pnpm-lock.yaml
	$(PNPM) install --frozen-lockfile

dev: env ## Vite dev server with hot reload on http://localhost:3000 (backend on :8000)
	$(PNPM) --filter web dev

build: ## Production build of the app (apps/web/dist)
	$(PNPM) turbo run build

preview: build ## Serve the production build on http://localhost:3000 (no API proxy: use `make up` for that)
	$(PNPM) --filter web preview

up: env ## Build and start the frontend in Docker on http://localhost:3000
	$(COMPOSE) up -d --build
	@echo "Open http://localhost:3000  (the backend must run from the Live-Trading-Dashboard repo)"

down: ## Stop the frontend container
	$(COMPOSE) down

restart: down up ## Rebuild and restart the frontend container

logs: ## Follow the frontend container's log
	$(COMPOSE) logs -f --tail=100

ps: ## Show the frontend container
	$(COMPOSE) ps

test: ## Unit and component tests (every workspace package)
	$(PNPM) turbo run test

test-coverage: ## Tests with coverage (apps/web/coverage, packages/*/coverage)
	$(PNPM) turbo run test:coverage

coverage-changed: test-coverage ## CI's check: at least 80 % of the lines changed since origin/main are tested (commit first)
	node scripts/check-coverage-paths.mjs
	uvx diff-cover apps/web/coverage/lcov.info packages/*/coverage/lcov.info --compare-branch=origin/main --fail-under=80

e2e: ## Playwright tests against http://localhost:3000 with the real backend (first time: make e2e-install)
	E2E_BASE_URL=$${E2E_BASE_URL:-http://localhost:3000} $(PNPM) --filter web e2e

e2e-mocked: ## Playwright tests that answer the API themselves (needs only `make dev` or `make up`)
	E2E_BASE_URL=$${E2E_BASE_URL:-http://localhost:3000} $(PNPM) --filter web e2e mocked/

e2e-install: ## Download the Chromium that Playwright uses (once)
	$(PNPM) --filter web exec playwright install chromium

lint: ## ESLint and Prettier check
	$(PNPM) turbo run lint && $(PNPM) format:check

typecheck: ## tsc --strict in every package
	$(PNPM) turbo run check-types

fmt: ## Format all code (Prettier)
	$(PNPM) format

check: lint typecheck test ## Everything CI runs, locally

gen-types: ## Regenerate API types and the StrategySpec Zod schema from the backend repo (BACKEND_REPO in .env)
	cd "$(BACKEND_REPO)/backend" && uv run python -m app.scripts.export_openapi openapi.json \
	  && uv run python -m app.scripts.export_spec_schema "$(CURDIR)/packages/strategy-spec/schema/strategy-spec.v1.json"
	OPENAPI_SOURCE="$$(cd "$(BACKEND_REPO)" && pwd)/backend/openapi.json" $(PNPM) --filter @desk/api-client gen
	$(PNPM) --filter @desk/strategy-spec gen

hooks: ## Install the git pre-commit hooks (needs uv: brew install uv)
	uvx pre-commit install

clean: ## Remove build output and caches
	rm -rf apps/web/dist apps/web/coverage packages/*/coverage .turbo apps/web/test-results apps/web/playwright-report
