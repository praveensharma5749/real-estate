# Project
Real Estate IQ — Phase 1 web platform where property owners (sellers) and brokers list and manage properties, with an admin console for reviews, duplicates and accounts (no account approval since CHG-014).

# Where the truth lives
- Product requirements: docs/product/prd.md (IDs like EXP-007)
- What each part does now: specs/<capability>/spec.md
- Why decisions were made: docs/architecture/adr/
- Change records: docs/changes/CHG-NNN-*.md

# Rules
- Any behaviour change: use /change. Update the spec first, show me, wait for OK, then code.
- Never build what is not in an approved spec. If unclear, ask.
- Write the failing test first. Test names include the requirement ID.
- Mark guesses [ASSUMPTION] and unknowns [NEEDS CLARIFICATION].
- Follow the IT coding rules in docs/Standard IT Rules_ Generic Code Practices.md. Where they conflict with this file, the project's conventions win (as that file says); point out the conflict.
- Before saying "done", show the test command and its output.
- After every development (any code change), run the code-quality skill, then the test-all skill, before saying "done". A Stop hook enforces this.
- Use only this repo's SDD setup (/change, /adr, specs/, docs/). Do not install or use OpenSpec, Spec Kit or other SDD frameworks.
- UI: the current Phase 1 look is the approved baseline (ADR-0007). Build new screens from apps/web/components/ui.tsx and the tokens in apps/web/app/globals.css; no new visual style.

# Team (two developers share this repo on GitHub)
- Before every commit: `git fetch`, then check what the other developer pushed (`git log HEAD..origin/main`, `gh pr list`). If main moved, merge it into your branch and run the test-all skill again before committing. If both of you changed the same file, spec or migration number, stop and tell the user before committing.
- Never commit to main directly. One branch per change, named `chg-NNN-short-slug` (or `fix-short-slug`), merged through a pull request.
- Before creating a CHG record, ADR or migration: `git pull` and check open pull requests, then take the next free number. Migration file names start with the current date and time (`YYYYMMDDHHMMSS_name.sql`) so two developers never clash.
- Never edit an applied migration; add a new one.
- Before starting work, `git pull` and run `pnpm test`; before opening a pull request, merge the latest main and run the test-all skill again.
- When a change touches a spec another open branch also changes, say so in the pull request.
- Secrets stay in each developer's own git-ignored `apps/api/.env`; never commit keys.

# Coding principles (from Karpathy skills, github.com/forrestchang/andrej-karpathy-skills)
- Think before coding: state your assumptions and the plan; if something is unclear, ask instead of guessing.
- Simplicity first: write the least code that meets the spec; no extra features, options or abstractions.
- Surgical changes: touch only what the task needs; don't refactor or reformat unrelated code.
- Verifiable goals: turn each task into a check (usually a test) and loop until it passes.

# Commands
- Test: `pnpm test`   One file: `pnpm --filter @re/api exec vitest run test/<file>`
- Types: `pnpm typecheck`
- Requirement coverage: `pnpm test:coverage`
- Browser smoke test (API and web running): `pnpm test:smoke`
- Lint: (not set up yet)
