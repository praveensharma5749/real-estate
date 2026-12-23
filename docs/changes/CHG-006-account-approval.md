# CHG-006: Admin approval of new accounts
Status: Done (2026-12-23). Approved by user 2026-12-23

## Request
User, 2026-12-23: "When a new user is registered admin should get a request he can approve it or reject it. While listing the
property if anything found then only we will route to an admin otherwise they will be published." (The listing part already
works this way since CHG-005: only flagged listings go to the admin; it does not change.)

User answers (2026-12-23):
- Waiting accounts **can log in**, but **everything is disabled** and they see a message that the account is not approved yet.
- A rejected account sees on its dashboard **"Your account is not approved"**.
- **Sellers and brokers** both need approval.
- **Existing accounts need approval too** (all current accounts start as waiting).

## Product rules that change
- AUTH-004 "No approval" → new accounts wait for the admin (Pending), then Approved or Not approved.
- New business rule BR-006: only Approved accounts can create, edit, publish, change status, delete or upload.
- Admin gains an accounts queue (ADM-005, ADM-006). Listing review (ADM-002–004) is unchanged.

## Spec changes
- `specs/accounts/spec.md`: AUTH-004 rewritten (account approval status); new AUTH-011 (what a waiting or not-approved user can do).
- `specs/admin/spec.md`: new ADM-005 accounts queue, ADM-006 approve / reject an account (history kept).
- `specs/dashboard/spec.md`: DSH-004 account status message.
- `docs/product/prd.md`: AUTH-004, AUTH-011, ADM-005, ADM-006, DSH-004, BR-006, decision D9, assumptions A21–A25.

## Needs an ADR first
No. One status column on users plus a decisions table, inside the existing admin design (ADR-0009).

## Out of scope
Email/SMS to the user when approved or rejected (they see it on the dashboard); admin editing user details; deleting accounts;
several admin accounts or roles.

## Tasks
- [x] Approval of this change
- [x] Failing tests first: AUTH-004, AUTH-011, ADM-005, ADM-006 (apps/api/test/account-approval.test.ts, 9 tests); the old "AUTH-004 no pending state" test removed (replaced)
- [x] Migration 20261223000007_account_approval.sql (users.approval_status / approval_reason, account_reviews); every existing account is Pending (D9); applied locally
- [x] API: one guard refuses every listing/file change for not-approved accounts (403); session carries the status; admin GET /admin/accounts, POST approve / reject
- [x] Web: account message on every app page (DSH-004), Add property / Edit / actions / wizard disabled; admin Listings | Accounts tabs with the Pending count, approve, reject with reason, history
- [x] Docs: README, data-model.md
- [x] Reviewer pass. Fixed: the block could be avoided by writing the address in a different form (e.g. %6Cistings); the guard now checks the matched route; test added
- [x] Browser check (Playwright): register → Pending message, buttons disabled, wizard off; admin Accounts shows the account with count; reject needs a reason; user sees "not approved" with it; approve → message gone, Add property opens; no console errors

## Open point (from the reviewer)
- [NEEDS CLARIFICATION] A not-approved user can still edit their profile on Account (name, broker agency, RERA number, email) and delete the account. A broker could also change business details after approval without another review. Should profile changes be blocked while not approved, and should a broker's changed business details need approval again?

## Proof
`pnpm test` → apps/api: Test Files 5 passed (5), Tests 102 passed (102). `pnpm typecheck` → shared, api, web: Done (no errors).
