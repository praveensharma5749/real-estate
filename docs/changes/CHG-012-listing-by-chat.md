# CHG-012: Listing by chat for owners and brokers
## Request
Status: Proposed (2026-12-23), built on the user's instruction ("Ok" to owner and broker listing first, sale and rent together; PRD D12).
## Spec changes   IDs added / changed / removed
Added CLS-001..010 (specs/listing-chat). Changed CNV-003 (`my listings`), CNV-006 (approved accounts list in chat). docs/plan/whatsapp-sales/sales-listing-chat.md stays the full target; SON-11's
10-minute undo (B7) is replaced by "renew", which works at any time.
## Needs an ADR first
No: it uses ADR-0006, ADR-0010 and ADR-0011.
## Changes to existing web code (behaviour unchanged, all earlier tests pass)
Moved out of the routes so that web and chat share them: `publish.ts` (publish, status), `addPhoto.ts` (photo checks), `bestPin` in `geocode.ts`. Possible duplicates (LST-021 to LST-024) follow the same code; in chat the comparison is shown as
text before the person can send the listing to the team. Admin approve and reject of a listing now also tell the
owner on WhatsApp when a chat is linked.
## Decisions needed
- [NEEDS CLARIFICATION] **Q14** On the web a broker still only ticks "the owner authorised this". BRK-03 asks for the owner's own yes there too. Use the same link for web listings?
## Known limits
Messages about a refused value come from the web form's rules and are in English inside Hindi chats. The pin comes from OpenStreetMap's public server while developing (A11). Without a Gemini key every photo is
"AI check could not run", so every listing goes to the admin (LST-020).
## Tasks
- [ ] User approves the spec
- [x] Migration 20261224130200_listing_by_chat.sql: `chat_drafts`, `owner_confirmations`
- [x] Questions, place, photos, preview, publish, owner's yes, plain-word changes, my listings
- [x] 4 more templates (account approved, not approved, owner agreed, owner said no): 22 in all
- [ ] Try it on Meta's test number, photos above all
- [ ] Reviewer agent pass: not run
## Proof
2026-12-24, on top of CHG-007, CHG-008 and the team-setup branch:
- `pnpm typecheck` → shared, api, web: Done
- `pnpm test` → Test Files 9 passed (9), Tests 222 passed (222)
- `pnpm test:coverage` → Requirement IDs in specs: 105, with a test: 100 (5 UI-only, listed in the script)
- `pnpm test:smoke` → 14 passed, 0 failed (2 new: CAC-004, CAC-005 pages)
- `pnpm bot:chat` → sign-up with the SMS code from the log, approval, a rental flat with 3 photos, sent to the admin queue
The last two ran on Linux with files kept in memory, not in Supabase Storage. Nothing was tried against Meta or a real SMS service.
