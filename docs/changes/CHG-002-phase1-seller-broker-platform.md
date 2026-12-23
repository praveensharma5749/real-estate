# CHG-002: Phase 1 — seller and broker web platform (replaces v1)
## Request
Status: Done (2026-12-23). Approved 2026-12-23, user: "approved"
The "Phase 1 Development" brief of 2026-12-23: premium landing page; Seller/Broker registration
with immediate login (no approval); secure email/mobile + password auth with forgot password;
dashboard; 7-step listing wizard for sale/rent/lease across residential, commercial and land;
images and documents; listing management; profile. No WhatsApp, buyers, enquiries, payments or
admin approval. User decisions: delete v1; reset by email; seed major Indian cities.
## Spec changes   IDs added / changed / removed
Added: LND-001..003, AUTH-001..010, PRF-001..004, DSH-001..002, LST-001..015 (new meaning),
MNG-001..005, BR-001..006.
Removed (with the v1 code): ACC-*, v1 LST-*, WEB-*, WAS-*, ENQ-*, ADM-*, v1 BR-*.
Files: docs/product/prd.md, docs/plan/phase1-plan.md, specs/{accounts,profile,landing,dashboard,
listings,listing-management}/spec.md; removed specs/{whatsapp-search,enquiries,admin,public-pages};
ADR-0004..0007 (Accepted); ADR-0003 superseded.
## Tasks
1. Removed v1 code; migrations 20261223000001 (schema), …0002 (master data), …0003 (city centres for the map, PRD A8), …0004 (area precision).
2. Shared Zod rules (packages/shared): accounts, listing input, per-type publish checks.
3. API (apps/api): auth with scrypt + hashed sessions + email reset + lockout (account and IP); profile; meta; listings CRUD/publish/status; images (WebP + thumbnail, cover, order); private documents; dashboard.
4. Web (apps/web): design system (Tailwind 4, own components, self-hosted fonts, Lucide), landing, register/login/forgot/reset, app shell, dashboard, properties list (grid/list, search, filters, sort, pages), 7-step wizard with map pin, detail page, account.
5. Independent review against the specs: 12 findings; fixed with tests: open redirect after login, area precision on reload, oversize area 500, hidden-field errors blocking the wizard, IP lockout, older reset links, reset-email failure leaking account existence, unknown city 500, card area rounding, dashboard ordering, endless spinners on failed loads.
   Not done (minor): country is fixed to India (only country seeded); state and city of a draft saved before choosing a locality are not kept.
6. Product name "Real Estate IQ" (PRD D4).
## Proof
- `pnpm test`: 2 files, 49 tests passed (test names carry the requirement IDs).
- `pnpm typecheck`: api, web, shared clean.
- Browser check (Playwright) at 390 / 820 / 1440 px: register → 7 steps with map pin and 3 photos → publish → list → detail → account; no console errors, no horizontal overflow; logged-out visit goes to login with next=; `next=/%5Cevil` (a backslash) lands on /dashboard.
- Reset email delivered to the local mailbox (http://localhost:54324).
