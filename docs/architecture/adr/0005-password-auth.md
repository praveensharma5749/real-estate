# ADR-0005: Email/mobile + password login with server sessions; reset by email
Status: Accepted        Date: 2026-12-23
## Context      AUTH-001..010 need password login, reset and immediate access. The R1 drafts (m0 M0-F) had WhatsApp-link login only; WhatsApp is out of Phase 1. Supabase Auth (GoTrue) is available locally.
## Options
1. Supabase Auth. Pro: ready-made reset emails. Con: a second user store beside ours; mobile+password login and custom fields need extra glue; harder to tie to our users table and API checks.
2. Own auth in the API: Node's built-in `scrypt` hashing, random session ids (only their hash stored) in an http-only cookie, reset tokens hashed and single-use, emails via SMTP (Nodemailer). Pro: one user table, simple to test, no new service. Con: we own the security code.
## Decision     Option 2, reusing the v1 session pattern. Email is sent through SMTP: locally Supabase's test mailbox (Mailpit, web view http://localhost:54324); before launch a sending service (user decision D2).
## Consequences Login by email or mobile is easy. Rate limiting and lockout are ours to test (AUTH-006). Adding WhatsApp login later is one more way to create a session.
## Affects      AUTH-001..010, PRF-002..004; specs/accounts/spec.md
