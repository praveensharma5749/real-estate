# CHG-011: Accounts made in chat
## Request
Status: Proposed (2026-12-23), built on the user's instruction. User, 2026-12-23: "They can create with phone number and receive a sms otp
which they enter in the chat itself." Email and password are optional for these accounts; admin approval stays the same for everyone.
## Spec changes   IDs added / changed / removed
Added CAC-001..006 (specs/chat-accounts). Changed CNV-006, CNV-007. PRD decisions D11 to D13.
## Needs an ADR first
Yes: ADR-0011 (Proposed).
## Decisions needed
- [NEEDS CLARIFICATION] **Q11 SMS service.** Which one, and who registers the company on the telecom DLT system? Until then chat sign-up works in development only.
- [NEEDS CLARIFICATION] **Q12** Skip the SMS when the number is the WhatsApp number they are writing from? WhatsApp has already proved it; it saves a cost and a step.
- [NEEDS CLARIFICATION] **Q13** May a waiting account prepare a draft in chat? Today nothing works until approval (AUTH-011), so people must come back later.
## Known limits
A chat account cannot add an email or password on the web yet: Account asks for the current password. Terms of use are not shown in chat (none are written yet, B6).
## Tasks
- [ ] User approves the spec and ADR-0011
- [x] Migration 20261224130100_chat_accounts.sql: `users.email` and `password_hash` may be empty; `chat_codes`, `chat_links`; `wa_contacts.user_id`
- [x] Sign-up flow, SMS codes, linking, login links, approval notices, deletion
- [x] Web: /chat-login, /link-chat; admin and account pages allow an empty email
- [x] Deleting an account now also removes its video files (they were left in storage before)
## Proof
18 tests in test/chat-accounts.test.ts; full run and browser check in CHG-012.
