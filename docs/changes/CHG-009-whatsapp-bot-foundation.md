# CHG-009: WhatsApp bot foundation — channel, conversation engine, notifications
## Request
Status: Proposed (2026-12-23). User, 2026-12-23: "create specs and start the dev". Built on a branch ahead of the usual
spec approval because of that instruction; **the specs still need the user's "approved" before merge**.

Source: the WhatsApp chatbot handoff brief and the technical design (private documents, not in this repository).
This is the shared layer every chat flow will use. It ends at a working "hello" conversation: menu, language, privacy
notice, alerts choice, and a hand-over to the web app for people who want to list.
## Spec changes   IDs added / changed / removed
Added: WAC-001..010 (specs/whatsapp-channel), CNV-001..009 (specs/conversation), NTF-001..008 (specs/notifications).
Changed: PRD "Not in scope" (the WhatsApp foundation is now in scope), PRD roles (Chat user), BR-007 and BR-008 added.
Unchanged: every Phase 1 web requirement. No existing table, route or screen changes.
## Needs an ADR first
Yes: `docs/architecture/adr/0010-whatsapp-bot-foundation.md` (Proposed).
## Numbering
First written as CHG-006 to CHG-010 on 2026-12-23. Renumbered to CHG-009 to CHG-012 on 2026-12-24, with date-and-time migrations, because main had taken those
numbers (Team rules in CLAUDE.md). ADR-0010 and ADR-0011 kept their numbers.
## Out of scope (next changes)
Owner listing in chat, search, enquiries, visits; AI understanding of free text (keywords only for now); voice notes and
photos (politely refused); web chat; `login` link; screens in the admin console for failed items, the block list and costs;
usage alerts to the team; builders' own numbers.
## Decisions
Q1 and Q4 were answered by the user on 2026-12-23 (PRD D11, D13). Q2 is built as suggested (CAC-004). Q3 and Q5 are open.

- [NEEDS CLARIFICATION] **Q1 Accounts.** `users` requires an email and a password (ADR-0005); someone listing by chat has neither.
  Options: (a) make both optional for people who join by WhatsApp; (b) ask for an email in chat; (c) finish on the web. Whichever is
  chosen, the account waits for the admin like any other (AUTH-004, AUTH-011), so a chat listing can be drafted but not published until then.
- [NEEDS CLARIFICATION] **Q2 Linking a chat to an existing web account.** Web sign-up does not verify the mobile number (A2), so
  matching on the number alone would let whoever really owns that number into the account. Suggested: link only after the person
  is signed in on the web and confirms from there. The `login` command waits for this.
- [NEEDS CLARIFICATION] **Q3 Requirement IDs clash.** The brief's LST-01–09 (similar listings, approvals, neighbourhood score) are different
  from this repository's LST-001–024. Suggested: rename the brief's group to CHK before its specs are written.
- [NEEDS CLARIFICATION] **Q4 Empty searches.** ADR-0001 says strict locality; the brief's TEN-07 says always suggest other areas.
- [NEEDS CLARIFICATION] **Q5 Who answers `agent`?** For now an email goes to BOT_TEAM_EMAIL. The named grievance contact is also open.
## Tasks
- [ ] User approves the specs and ADR-0010
- [x] Migration 20261224130000_whatsapp_bot.sql (8 tables; nothing existing changed)
- [x] WhatsApp adapter: signed webhook, internal format, sending, limits, delivery status (WAC-001..010)
- [x] Conversation engine, menu, notice, alerts, commands, English and Hindi (CNV-001..009)
- [x] Notification service, costs, 18 template texts (NTF-001..008), docs/whatsapp-templates.md
- [x] pg-boss worker; `pnpm bot:chat` for local use
- [x] README, data-model.md, .env.example
- [ ] Reviewer agent pass (step 8 of /change) — not run; the author checked code against the specs
- [ ] Try it on Meta's test number (needs the Meta app's four settings)
- [ ] Native review of the Hindi wording (B4); legal check of the privacy notice (B6)
## Proof
`pnpm test` → apps/api: Test Files 6 passed (6), Tests 162 passed (162): the earlier tests unchanged, 60 new in test/bot.test.ts.
`pnpm typecheck` → shared, api, web: Done (no errors).
Live run in local mode (API, pg-boss, PostgreSQL 16 + PostGIS): menu → Sell → notice → alerts → web link, help in Hindi, my data,
delete me; the log held no verify token and no phone number. Files were kept in memory for that run, not in Supabase Storage.
Tests and code were written together, not failing-test-first.
