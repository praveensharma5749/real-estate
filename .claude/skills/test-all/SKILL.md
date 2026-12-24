---
name: test-all
description: Tests every feature built so far, not only the last change - type check, the full API test suite, requirement coverage (every spec ID has a test) and a browser smoke test of all pages. Run it automatically after every development, after the code-quality skill, and before saying "done"; also when asked to test everything.
---
# Test all features

Run every step even if an earlier one fails, then report. Never read `.env` files.

## 1. Make sure the local stack is up
- Database: `docker ps --format '{{.Names}}'` must list `supabase_db_real-estate`; if not, run `pnpm db:start`.
- New migrations in `supabase/migrations/` that the local database does not have yet: apply them (the tests build their own database, but the running app needs them).
- API on port 4000 and web on port 3000: check with `curl -s -o /dev/null -w "%{http_code}" localhost:4000/api/v1/meta` and `localhost:3000`. If one is down, start it in the background (`pnpm dev:api`, `pnpm dev:web`) and wait until it answers. Stop only servers you started.

## 2. Type check
`pnpm typecheck` — all of shared, api and web must say Done.

## 3. Full test suite (every feature)
`pnpm test` — all API tests (accounts, listings, photos and pin, review and AI check, duplicates, account approval, admin). All must pass. A failing test is fixed in the code (or the test, if the spec changed through /change), never skipped or deleted.

## 4. Requirement coverage
`pnpm test:coverage` — every requirement ID in `specs/*/spec.md` must appear in a test name (CLAUDE.md rule). A MISSING ID means: write the test (named with the ID) for what the spec says. Only rules that exist only on screen go in the script's `UI_ONLY` list, with the reason, and must be checked in step 5.

## 5. Browser smoke test (all pages)
`pnpm test:smoke` — registers a fresh seller, checks the landing page (desktop and phone), the pending-account message, admin login, sidebar, overview, review queue, all listings, accounts, approving, the wizard, My properties and Account, with no console errors. Screenshots in `e2e/shots/`.
- When the development added or changed a page, add a check for it to `e2e/smoke.mjs` (named with its requirement ID) in the same style.
- If a check fails, open its screenshot, find the cause and fix it.

## 6. Report
Show the commands and their result lines, e.g.:
```
pnpm typecheck      → shared, api, web: Done
pnpm test           → Test Files N passed, Tests N passed
pnpm test:coverage  → Requirement IDs N, with a test N (UI-only: ...)
pnpm test:smoke     → N passed, 0 failed
```
Then list anything that failed and what was done about it. Only say "done" when all four pass.

## 7. Mark the run
When all four pass, run `touch .claude/.checks-ran`. The project Stop hook (`.claude/hooks/checks-gate.mjs`) compares this file's time with changed files under apps/, packages/, supabase/, e2e/ and scripts/, and blocks stopping until both skills have run after the latest change. Do not touch it when a check failed.
