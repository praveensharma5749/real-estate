# Project
<one line: what the app is and who it is for>
# Where the truth lives- Product requirements: docs/product/prd.md (IDs like EXP-007)- What each part does now: specs/<capability>/spec.md- Why decisions were made: docs/architecture/adr/
# Rules- Any behaviour change: use /change. Update the spec first, show me, wait for 
OK, then code.- Never build what is not in an approved spec. If unclear, ask.- Write the failing test first. Test names include the requirement ID.- Mark guesses [ASSUMPTION] and unknowns [NEEDS CLARIFICATION].- Before saying "done", show the test command and its output.- Use only this repo's SDD setup (/change, /adr, specs/, docs/). Do not 
install or use OpenSpec, Spec Kit or other SDD frameworks.
# Coding principles (from Karpathy skills, github.com/forrestchang/andrej
karpathy-skills)- Think before coding: state your assumptions and the plan; if something is 
unclear, ask instead of guessing.- Simplicity first: write the least code that meets the spec; no extra 
features, options or abstractions.- Surgical changes: touch only what the task needs; don't refactor or 
reformat unrelated code.- Verifiable goals: turn each task into a check (usually a test) and loop 
until it passes.
# Commands        
(fill in after the skeleton app exists)- Test: pnpm test   One file: pnpm --filter @re/api exec vitest run test/<file>   Types: pnpm typecheck   Lint: (not set up yet)