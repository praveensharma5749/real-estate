# CHG-008: Duplicate photos are checked only within one user's listings
Status: Done (2026-12-23). Approved by user 2026-12-23.

## Request
User, 2026-12-23: "it should be based on single user: if Praveen has two listings and uses the same photo it should flag it; on a different user it should not flag it."
Answer to the follow-up question: Praveen's own repeated photo keeps being **refused at upload** (LST-016), as today.

## Product rules that change
- LST-023 (CHG-007): the listing is no longer tagged "Possibly duplicate" when its photos match **another user's** listing. Photos are compared only within one user's listings, where a repeat is already refused at upload (LST-016).
- LST-024 and ADM-007: the comparison no longer has matching photos (address matches only).
- A27 removed. D10 updated.
- Unchanged: LST-021 (another user's listing at the same address) and LST-022 (the user's own listing at the same address).

## Spec changes
- `specs/listings/spec.md`: LST-013, LST-023, LST-024
- `specs/admin/spec.md`: ADM-007
- `docs/product/prd.md`: BR-001, LST-023, A27, D10

## Needs an ADR first
No.

## Out of scope
Nothing else changes in CHG-007.

## Tasks
- [x] Approval of this change
- [x] Tests first (apps/api/test/duplicates.test.ts):
  - LST-023 another user's same photos at a different address → goes live, not flagged
  - LST-023 the same user's photo on another listing is refused at upload at any address
  - LST-021 same address plus same photos from another user → only the address reason, no photos in the comparison
  - CHG-007 photo-match tests removed or changed
- [x] API: `findDuplicates` matches on address only; comparisons carry no photos
- [x] Web: the matching-photos parts removed from the user's dialog and from the admin review page
- [x] Docs: README; CHG-007 open points updated
- [x] Browser check (Playwright):
  - another user with the same photos → Active
  - own same-address listing still blocked until the tick
  - admin page has no photo section
  - no console errors
- Note: listings tagged during the CHG-007 browser checks because of photo matches keep their tag. The admin can clear it with "Not a duplicate", or send the listing back.

## Proof
- `pnpm test` → apps/api: Test Files 6 passed (6), Tests 118 passed (118)
- `pnpm typecheck` → shared, api, web: Done (no errors)
