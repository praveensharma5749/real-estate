# CHG-015: Review queue shows the newest listings first
## Request
Status: Done

"we need to show latest listing and user at top in the list for admin."
All listings (ADM-010) and Accounts (ADM-011) already show the newest first. The user chose to change only the Review queue, which showed the oldest first.

## Spec changes   IDs added / changed / removed
- Changed ADM-002 (specs/admin/spec.md): listings In review are shown newest first (latest submitted at the top), not oldest first.
- Unchanged: ADM-009 overview box still shows the 5 oldest waiting listings; ADM-010 and ADM-011 were already newest first; the read-only lists of other statuses were already newest first.
- PRD: no change (ADM-002 there does not name an order).
- No ADR needed.

## Tasks
- [x] Test first: review.test.ts "ADM-002 the queue lists In review listings newest first (CHG-015) …" failed ([1, 2] instead of [2, 1])
- [x] apps/api/src/routes/admin.ts: review queue sorted by latest submission, newest first (ties by id, newest first)
- [x] Comment on the queue page updated

## Proof
```
pnpm typecheck      → shared, api, web: Done
pnpm test           → Test Files 10 passed (10), Tests 224 passed (224)
pnpm test:coverage  → Requirement IDs 105, with a test 101 (UI-only: ADM-008, LND-001, LND-002, LST-001)
pnpm test:smoke     → 15 passed, 0 failed
```
