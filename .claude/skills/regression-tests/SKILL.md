---
name: regression-tests
description: Run and extend regression tests after any change to frontend code in this repo. Use before every commit and whenever a test fails.
---

1. Find what changed: `git diff --name-only origin/main...HEAD` plus uncommitted files (`git status --short`).
2. Run the related tests first:
   - `pnpm turbo run test --filter=...[HEAD]` (changed workspace packages), or in a package
     `pnpm exec vitest related --run <changed files>`.
3. Add or update tests for the change: a unit test for new logic, a component test (Testing Library) for
   new UI behaviour, a Playwright test for a new screen flow (`apps/web/e2e`; flows that need an API the
   backend does not have yet go under `e2e/mocked/` and answer it with `page.route`).
   This is required for every feature, not optional: a feature without tests is not done.
   Then remove what the change left unused: dead components, files, fixtures, tests of removed code,
   config keys, types and docs. `grep` for each removed name to confirm nothing still refers to it, and
   run the TypeScript lint for unused imports.
4. Run the full suite: `make check` (lint, Prettier, tsc, vitest), then `make e2e-mocked` for screen flows,
   and `make e2e` when the backend is running.
5. Never delete, skip or loosen a test to make a change pass. If a test must change, say why.
6. Report: tests run, passed, failed, and coverage (`make test-coverage`; CI wants 80 % on changed lines).
