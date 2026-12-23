# CHG-007: Possible duplicate listings and a fuller admin console
Status: Done (2026-12-23). Approved by user 2026-12-23: "make the change and go with the changes which I asked above"; users never mark a listing unique, only the admin. Q1 and Q2 go as drafted.

## Request
User, 2026-12-23:
1. If a user (e.g. Praveen) already has a live listing and lists the same property again, it should not be allowed; the user can compare the two and move forward by marking it.
2. If the address is different but the images are the same, flag it as a duplicate.
3. Only the admin can mark it "Not a duplicate".
4. When a listing is flagged as possibly duplicate, both the user and the admin can compare it.
5. Admin dashboard: a list of all users and all listings, a left sidebar, and the same look as the seller dashboard.

## Product rules that change
- LST-021 now covers other users' listings only and gives the "Possibly duplicate" tag (it was "Same address").
- New LST-022: a user's own listing at the same address is blocked until they compare and confirm; then it goes to the admin.
- New LST-023: photos matching another user's listing at a different address are flagged.
- New LST-024: a comparison table for the user (and the admin).
- New ADM-007 to ADM-011: "Not a duplicate" (admin only), sidebar layout, overview, all listings, all users.
- New decision D10 and assumptions A26–A30. "Not in scope" now excludes only admin editing and deleting.

## Spec changes
- `specs/listings/spec.md`: LST-013 (flag reasons), LST-021 changed, new LST-022, LST-023, LST-024.
- `specs/admin/spec.md`: ADM-002 chip renamed, new ADM-007 to ADM-011.
- `docs/product/prd.md`: LST-021 to LST-024, ADM-007 to ADM-011, BR-001, Not in scope, D10, A26–A30.

## Needs an ADR first
No. The photo fingerprints from LST-016 and the admin design from ADR-0009 are reused; the change adds one table of pairs cleared by the admin.

## Open questions
- [NEEDS CLARIFICATION Q1] Point 1 says "check it for a single user". Should the same-address check against **other users'** listings stay, now tagged "Possibly duplicate" (drafted this way), or be removed so that only a user's own listings are checked?
- [NEEDS CLARIFICATION Q2] When the matching listing belongs to **someone else**, what may the user see in the comparison? Drafted: only "Same" or "Different" per row and which of their own photos match. The other listing's owner, reference, values and photos are never shown, as decided in D7. The admin always sees everything.

## Out of scope
- the admin editing or deleting listings or users
- fuzzy address matching (typos, different wording)
- email or SMS to users about duplicates
- the seller removing the tag

## Tasks
- [x] Approval of this change (user, 2026-12-23: users never mark a listing unique; only the admin can; Q1 and Q2 as drafted)
- [x] Failing tests first: apps/api/test/duplicates.test.ts (16 tests: LST-021 to LST-024, ADM-002, ADM-007, ADM-009 to ADM-011); review.test.ts same-address tests updated to the new reasons and comparison
- [x] Migration 20261223000008_possible_duplicates.sql: `listings.possible_duplicate`, `duplicate_clears`, history action `not_duplicate`; applied locally
- [x] API: `findDuplicates` (own live listing at the same address, other users' listing at the same address, photo fingerprints matching other users' listings, cleared pairs left out); comparison rows for the owner (D7) and the admin; publish, edit of an Active listing and activate use it; `GET /listings/:id/duplicates`; admin `POST /admin/listings/:id/not-duplicate`, `GET /admin/overview`, `GET /admin/listings`, `GET /admin/accounts?status=all&q=`, `GET /admin/accounts/:id`; approve clears the tag
- [x] Web: publish dialog with comparison tables and the required tick for the user's own same-address listing; "Possibly duplicate" tag on cards and lists; Compare on the listing page; admin console with left sidebar and bottom bar (ADM-008), Overview, Review queue (moved to /admin/reviews), all Listings with search and filters, Accounts with All and search, one user's page, the full comparison with matching photos and "Not a duplicate" on the review page
- [x] Docs: README, data-model.md
- [x] Reviewer pass. Fixed:
  - the admin spec's Change log heading had been dropped
  - "Not a duplicate" cleared matches the admin had not seen (the 5-item limit); the admin now sees every match
  - the duplicate lookup ran outside the transaction
  - a matching listing tagged only because of this pair kept its tag
  - added tests for the photo pair cleared, an own address reached by an edit, and the tag after a send-back
- [x] Browser check (Playwright):
  - own same-address listing blocked; "Submit for review" disabled until the tick
  - comparison table with Price highlighted; Compare later from the listing page
  - photo match for another user shows only Same / Different and their own photos; the other listing's reference was not in the answer
  - admin sidebar, Overview counts, full comparison with matching photos side by side, "Not a duplicate" removes the tag and is in the history
  - Listings filter by tag and search by owner; Accounts All, search and the user page; phone layout
  - no console errors
- UI-only rules checked in the browser, not by automated tests: ADM-008 layout, LST-022 "no tick".

## Open points (from the reviewer)
- [NEEDS CLARIFICATION] Guessing other users' details:
  - A user can keep editing a draft and opening the comparison, and each "Same" or "Different" confirms a guess about another user's listing (for example bedrooms or floor).
  - The address check also tells them that a listing exists at an address.
  - This is the same kind of risk as the CHG-005 open point.
  - Options: limit how often the comparison can be opened, keep the comparison from the moment of submitting, or accept the risk.
- (Resolved by CHG-008) Photos are no longer compared across users, so the photo-scan cost and the live-listing photo question no longer apply.
- `/admin/reviews` still filters reasons in memory, up to 1,000 rows (as before).

## Proof
- `pnpm test` → apps/api: Test Files 6 passed (6), Tests 118 passed (118)
- `pnpm typecheck` → shared, api, web: Done (no errors)
