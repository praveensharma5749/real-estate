---
name: code-quality
description: Checks the code changed since the last commit for optimization and best practices (security, privacy, performance, simplicity, reuse of the design system), fixes real problems and reports the rest. Run it automatically after every development — any code change, with or without /change — before saying "done", and before the test-all skill.
argument-hint: "[optional: files or folder to check; default is everything changed since the last commit]"
---
# Code quality check

Scope: $ARGUMENTS (if empty: every file changed or added since the last commit).

## 1. Find what changed
- `git status --short` and `git diff HEAD --stat`; read each changed source file in full (not only the diff).
- Skip: docs, specs, lockfiles, `.env*` files (never read them), generated files, `e2e/shots/`.

## 2. Check each file against this list
Look only for real problems. Skip style and formatting (no linter is set up yet).

**Security and privacy (most important)**
- SQL only through postgres.js tagged templates (`sql\`...\``); no `sql.unsafe` with user input; LIKE patterns escaped as in routes/listings.ts.
- Every new API route has the right guard: `requireUser` for seller/broker routes, the admin `auth` preHandler for `/admin/*`; changes by not-approved accounts are blocked by the AUTH-011 guard in app.ts (it matches `/api/v1/listings*`; check new change routes fall under it).
- Input validated with Zod on the server (LST-015); no trust in the browser.
- BR-004 / D7: nothing about another user's listing (owner, reference, values, photos, ids) reaches a seller or broker; phone numbers, addresses and exact pins only to the owner and the admin.
- No secrets, keys or passwords in code, logs or error messages; Gemini key never printed.

**Correctness**
- Error cases return the messages the spec gives; 404 (not 403) for another user's listing (MNG-005).
- Multi-step writes inside `sql.begin`; checks that must not race use `for update` or a conditional `update ... where`.
- React: hooks before early returns; effects clean up timers; no state updates after unmount loops.

**Performance**
- No query inside a loop over rows when one query would do (N+1); lists are paginated (`PAGE` / `PAGE_SIZE`); no unbounded `select` on growing tables.
- New `where` / `order by` on large tables have an index in a migration.
- No heavy work on every request that could run once (e.g. `loadMeta` repeated in one handler).

**Simplicity and reuse (CLAUDE.md coding principles)**
- Least code that meets the spec: no unused exports, options, parameters or dead branches; no duplicate helpers when one exists (`CARD`, `formatINR`, `ui.tsx` components, `Compare.tsx`, `ReviewDialog.tsx`).
- UI uses the approved design system (ADR-0007, memory "UI style approved"): `ui.tsx` components, `card`, brand/sand/ink tokens, `StatusBadge`; no new colours or one-off component libraries.
- Comments say why and name the requirement ID; no commented-out code.
- Surgical: nothing changed outside what the task needed.

## 3. Act
- Fix real problems that are inside the task's scope, smallest change possible; behaviour changes go through /change instead.
- If a fix changes behaviour or needs a decision, do not fix it: list it as an open point marked [NEEDS CLARIFICATION].
- After fixes run `pnpm typecheck` and the affected test file.

## 4. Report (short)
A list: `file:line — problem — fixed / open`. If nothing was found, say "Code quality: no problems found" in one line. Then run the **test-all** skill.
