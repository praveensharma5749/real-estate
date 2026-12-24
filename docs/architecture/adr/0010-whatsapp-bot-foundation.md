# ADR-0010: WhatsApp contacts apart from web users, two IDs per contact, saved outbox, pg-boss
Status: Proposed        Date: 2026-12-23
## Context      CHG-009 starts the WhatsApp phase that ADR-0004 postponed. Four choices are hard to reverse later: how a chat person is identified, whether they are a row in `users`, how messages survive a crash, and what runs background work. Affects WAC-*, CNV-*, NTF-*.
## Options
**Who a chat person is**
1. A row in `users`. Con: `users` needs an email, password and Indian mobile (ADR-0005); most chat people have only a WhatsApp identity.
2. A separate `wa_contacts` table, linked to `users` later when both sides are confirmed. Pro: no change to Phase 1; foreign numbers work. Con: one more join later.

**How they are identified**
1. Phone number only. Con: since 2026 Meta sends a business-scoped user ID and may leave the number out for people who use a WhatsApp username. Usernames are reported as on hold in India, but not for people abroad (NRI buyers).
2. Meta's user ID first, phone number second; either may be missing. Pro: works in both cases; a recycled phone number does not inherit someone else's chat.

**Not losing messages**
1. Reply while handling the webhook (v1, ADR-0003). Con: a crash loses the message.
2. Save the incoming event, answer Meta, process in the background; save the new session state and the replies in one transaction, then send the saved replies in order. Pro: a crash or a Meta outage loses nothing and never runs a step twice. Con: if the server dies between Meta accepting a reply and us recording it, that one reply may be sent twice.

**Background work**
1. In-process chain (as in ADR-0009). Con: no retry with back-off, no schedule.
2. pg-boss, a job queue in our PostgreSQL. Pro: named in the technical design; retries, schedules, no new server; ADR-0003 already planned it. Con: a second database pool and its own `pgboss` schema.
## Decision     Option 2 in all four. The tables are the source of truth (`wa_events`, `wa_messages`, `wa_notifications`); pg-boss only wakes the worker, so a lost job is picked up by the every-minute sweep. The photo and video checks of ADR-0009 stay as they are.
## Consequences Any flow is safe to stop and resume at any step. Linking chats to web accounts needs its own decision (CHG-009 Q1, Q2). `DATABASE_URL` must allow a session connection (Supabase: direct or session pooler, not the transaction pooler).
## Affects      WAC-001..010, CNV-001..009, NTF-001..008; specs/whatsapp-channel, specs/conversation, specs/notifications
