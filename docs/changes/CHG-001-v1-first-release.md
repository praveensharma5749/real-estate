# CHG-001: v1 — web listing for owners/brokers, WhatsApp search and enquiry for buyers
## Request
Status: Done (2026-12-22). Approved 2026-12-22; user: "search and enquiry only on WhatsApp"
Build the first version from the "Development Prompt" of 2026-12-22: owners and
brokers register, get verified and list sale properties on the web; buyers
search and enquire only on WhatsApp in natural language (English, Hindi,
Hinglish, regional), with opt-in sharing of their number; listings are visible
on the web but there is no web search or web enquiry; basic admin.
## Spec changes   IDs added / changed / removed
Added (all new): ACC-001..005, LST-001..009, WEB-001..004, WAS-001..009,
ENQ-001..007, ADM-001..006, BR-001..007.
Files: docs/product/prd.md, docs/plan/v1-plan.md,
specs/{accounts,listings,public-pages,whatsapp-search,enquiries,admin}/spec.md,
docs/architecture/adr/0001-strict-locality-search.md,
docs/architecture/adr/0002-v1-stack-trims.md.
Changed before approval: WEB-002 browse page removed.
## Tasks
- [x] Workspace: pnpm monorepo (apps/api, apps/web, packages/shared), local Supabase (Postgres+PostGIS+pg_trgm+Storage)
- [x] Schema + Jaipur locality seed — supabase/migrations, supabase/seed.sql
- [x] Accounts: REGISTER/LOGIN links on WhatsApp, sessions, verification upload, admin decision (ACC-001..005)
- [x] Listings: sectioned form, type-dependent fields, shared validation, images (EXIF stripped), broker owner details, status rules (LST-001..009)
- [x] Public listing page, view only; no browse/search/enquiry on web (WEB-001..004)
- [x] WhatsApp search: rule reader + optional Gemini, strict locality, max 5 cards from DB (WAS-001..009)
- [x] Enquiry: consent, record, lister/owner notification (text in 24 h window, template outside), delivery status (ENQ-001..007)
- [x] Admin: users, verifications, listings review/deactivate, enquiries, audit log (ADM-001..006)
- [x] Local WhatsApp simulator (ADR-0003)
- [x] Reviewer pass: 8 gaps fixed with tests (deactivation sticking, published edits validated, no edits in review, locality typo follow-up, admin rights from config only, enquiry double tap, status order, ID must be a photo)
- [ ] Known, not fixed: "inside India" is a lat/lng rectangle (LST-003); carpet > built-up checked on submit, not on draft save
- [ ] Before going live: real WhatsApp app + 2 approved templates, Protomaps tiles instead of OSM (ADR-0003), pg-boss (ADR-0003)
## Proof
`pnpm test` → 8 test files, 99 tests passed (2026-12-22). `pnpm typecheck` clean for api, web, shared.
End-to-end run on the live local servers (register → verify → list → publish → WhatsApp search → enquiry → notifications) and a headless-browser check of every page: no errors.
No pull request yet (nothing committed).
