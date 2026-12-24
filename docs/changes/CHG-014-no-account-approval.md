# CHG-014: No admin approval for new accounts
## Request
Status: Done
User, 2026-12-24: "If a user is registering then they do not need any admin approval. They can start listing after account creation."

User answers (2026-12-24):
- Remove approvals entirely: the admin no longer approves or rejects accounts (no blocking either).
- Accounts that are waiting now (Pending) become active; so do accounts the admin rejected earlier.
- Accounts made in WhatsApp (CHG-011) follow the same rule.

Not changed: admin review of flagged listings (AI-suspected media, possible duplicates; ADM-002 to ADM-004, ADM-007, BR-001).

## Spec changes   IDs added / changed / removed
- Changed AUTH-004: accounts can list at once (specs/accounts)
- Removed AUTH-011 (limits while not approved), DSH-004 (dashboard account message), ADM-005 (accounts queue), ADM-006 (approve / reject)
- Changed ADM-008 (no Pending count), ADM-009 (no pending card or list), ADM-011 (no approval history or actions)
- Changed CAC-001 (after sign-up in chat the listing questions begin at once), CAC-006 (leaving only), CNV-006, CLS-001 (no waiting or not-approved accounts in chat)
- prd.md: AUTH-004, CAC-001, CAC-006, BR-006 removed, D14 supersedes D9, A21 to A25 obsolete, new A36

## Code that goes (planned)
- API: the "not approved" guard on listing and file changes, approval status in the session, admin approve / reject routes, Pending counts and lists; the bot's waiting and decision messages (CAC-006 approval part, CLS-001 not-approved stop)
- Web: account notice and disabled buttons, admin Pending tab, approve / reject buttons and approval history
- Tests: account-approval tests replaced by AUTH-004 tests (a new account can list at once); the chat tests for waiting accounts removed; smoke test without the approval step

## Database
New migration: every account becomes approved and new accounts default to approved.
The `approval_status` column and the `account_reviews` history table stay, unused, so no data is lost [ASSUMPTION A36];
they can be dropped later in a separate change.

## Needs an ADR first
No. It removes a feature inside the existing design (ADR-0009, ADR-0011).

## Tasks
- [x] Spec, PRD and change record updated and approved
- [x] Failing tests first: `accounts-open.test.ts` (AUTH-004, ADM-011; replaces `account-approval.test.ts`), updated `duplicates.test.ts` (ADM-009, ADM-011), `chat-accounts.test.ts` (CAC-001, CAC-006), `listing-chat.test.ts` (CLS-001)
- [x] Migration `20261224160943_no_account_approval.sql`: every account approved, default approved, index dropped (applied locally)
- [x] API: AUTH-011 guard, approval fields in session and `/auth/me`, admin approve/reject routes, Pending count and list removed; account list is every user, newest first
- [x] Bot: a chat sign-up goes straight into the listing questions ("account made" note); approval texts and the `account_approved` / `account_rejected` templates removed; `docs/whatsapp-templates.md` regenerated
- [x] Web: `useCanEdit`, `AccountNotice` and the disabled Add/Edit states removed; admin Accounts pages without tabs, approve/reject or history; overview without the Pending card and list
- [x] Smoke test, coverage list (DSH-004 removed), README, CLAUDE.md, data model, code-quality and test-all skill wording updated

## Proof
```
pnpm typecheck      → shared, api, web: Done
pnpm test           → Test Files 10 passed (10), Tests 224 passed (224)
pnpm test:coverage  → Requirement IDs 105, with a test 101 (UI-only: ADM-008, LND-001, LND-002, LST-001)
pnpm test:smoke     → 15 passed, 0 failed
```
