---
name: change
description: Make any behaviour change spec-first - new feature, changed rule, or rename. Updates specs before code and keeps all docs in sync.
disable-model-invocation: true
argument-hint: "<what should change>"
---
Change: $ARGUMENTS
1. Read CLAUDE.md rules, docs/product/prd.md, the related 
specs/<capability>/spec.md, related ADRs in docs/architecture/adr/, and 
docs/templates/change.md.
2. `git pull` on main and check open pull requests (`gh pr list`) for CHG
numbers already taken; take the next free number. Create the branch
`chg-NNN-<short-slug>` from main. Create
docs/changes/CHG-NNN-<short-slug>.md from the template with Status: Proposed.
3. Update specs/<capability>/spec.md (and docs/product/prd.md if a product 
rule changes). Add a line to the spec's Change log. Show me the diff.
4. If the change needs a big or hard-to-reverse decision, say so and stop: I 
will run /adr first.
5. STOP until I reply "approved". Then set the change record to Status: 
Approved.
6. Write failing tests named with the requirement ID, then the code, then run 
the tests until they pass.
7. Update any other affected docs (README, API, data model).
8. Ask the reviewer agent to compare the code and tests with the spec. Fix 
real gaps. Then run the code-quality skill and the test-all skill; fix
real issues.
9. Fill in Tasks and Proof in the change record, set Status: Done, and show 
me: files changed, test command and its output. Commit on the branch and
open a pull request to main only when I ask.