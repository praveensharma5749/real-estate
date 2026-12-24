# CHG-013: Property questions on the Property details step
## Request
Status: Done
User, 2026-12-24: add a set of questions to the listing form, under Property details: colony and building, security,
distance to nearby places, surroundings, inside the home, and parking and access (49 questions). Follow the IT rules in
docs/Standard IT Rules_ Generic Code Practices.md. Do not change any existing behaviour.

## Spec changes   IDs added / changed / removed
- Added LST-025 Property questions on the Property details step (optional)
- Added LST-026 Questions and answers come from master data
- Added LST-027 Server checks the answers
- Added LST-028 Answers shown on the property page, the review step and the admin listing page
- Added A31 to A35 to prd.md (A27 to A30 are taken by the open PR #2)
- Unchanged: publish rules (LST-013), duplicate compare (LST-024, A14), listing by chat (CLS-*)

## Decision needed (ADR)
Questions, answer options and answers are stored as master data plus one answers table:
- `property_question_sections`, `property_questions` (text, single or multiple choice), `property_question_options`
- `property_question_categories`: which property categories see a question
- `listing_question_answers` (listing, question, option); a foreign key makes sure the option belongs to the question

This is a constrained question/answer table, which ADR-0006 did not use for the main fields.
Recorded in ADR-0012 (ADR-0010 and ADR-0011 are taken by the open PR #2).

## Tasks
- [x] Migration 20261224142626_property_questions.sql: question master tables, answers table, seed of 49 questions (residential)
- [x] Shared schema: `answers` on the listing input; errors on `answers.N` belong to the Property details step
- [x] API: questions in /meta; answers checked, saved and loaded with the listing (LST-027)
- [x] Web: questions on the Property details step; answers on the review step, property page and admin listing page
- [x] `Segmented` accepts several selected values (multiple choice); existing uses unchanged
- [x] Docs: spec, PRD, ADR-0012, data model, CLAUDE.md (IT rules)
- [x] Smoke test check for LST-025 / LST-028
## Proof
- apps/api/test/property-questions.test.ts: 9 tests (LST-025, LST-026, LST-027, LST-028)
- pnpm typecheck: shared, api, web Done
- pnpm test: Test Files 7 passed, Tests 127 passed
- pnpm test:coverage: 66 requirement IDs, 61 with a test, 5 UI-only (unchanged list)
- pnpm test:smoke: 13 passed, 0 failed
- After merging main (CHG-009 to CHG-012): pnpm test 231 passed (10 files); coverage 109 IDs, 104 with a test; smoke 15 passed
- Pull request: https://github.com/praveensharma5749/real-estate/pull/3
