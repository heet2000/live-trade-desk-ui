---
name: regression-tests
description: Write and update the unit and regression tests for any change to frontend code in this repo. Use before every commit and when the owner asks to fix a failed CI check. The CI checks run on GitHub, not here.
---

1. Find what changed: `git diff --name-only origin/main...HEAD` plus uncommitted files (`git status --short`), and
   the tests of the changed files.
2. Add or update tests for the change: a unit test for new logic, a component test (Testing Library) for
   new UI behaviour, a Playwright test for a new screen flow (`apps/web/e2e`; flows that need an API the
   backend does not have yet go under `e2e/mocked/` and answer it with `page.route`).
   This is required for every feature, not optional: a feature without tests is not done.
   Unit tests alone are not enough. Also write regression tests:
   - for the existing features that the change touches, so that what works today still works;
   - for every bug fix, a test that fails without the fix.
   Then remove what the change left unused: dead components, files, fixtures, tests of removed code,
   config keys, types and docs. `grep` for each removed name to confirm nothing still refers to it, and
   remove unused imports.
3. Do not run the CI checks here (`make check`, `make test`, `make test-coverage`, `make build`): they run on GitHub
   when the pull request is open.
4. Never delete, skip or loosen a test to make a change pass. If a test must change, say why.
5. Report: the tests added or changed, and that they have not run yet. If the change touches a screen flow, say that
   CI does not run the Playwright tests. Never say that a check passes, or will pass, before it has run.
6. When a check fails on GitHub, the user asks for the fix. Read the failed job's log, fix the cause and push. Run a
   test here only if the user asks for it.
