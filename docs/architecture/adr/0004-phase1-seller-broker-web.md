# ADR-0004: Phase 1 is the seller/broker web platform; v1 WhatsApp slice removed
Status: Accepted        Date: 2026-12-23
## Context      The 2026-12-23 brief narrows Phase 1 to sellers and brokers on the web, with password login and no approval, WhatsApp and buyer side. The v1 code (CHG-001) is built around WhatsApp login, admin approval and enquiries. Affects all PRD IDs.
## Options
1. Keep v1 code switched off. Con: code to maintain and port to a new schema with no use now.
2. Keep v1 on a git branch. Pro: reusable later. (User declined.)
3. Delete v1 and build Phase 1 on a new schema. Pro: one clean codebase. Con: WhatsApp bot rebuilt later.
## Decision     Option 3 (user decision D1). Kept from v1 and ADR-0002: Node/TypeScript + Fastify API, Next.js web, Supabase local (Postgres + Storage), `sharp` for images, MapLibre map pin with OSM tiles while developing (replace before launch). ADR-0001 (strict-locality WhatsApp search) stays for the later bot phase.
## Consequences Simple Phase 1. The WhatsApp phase will add its tables and modules next to these, reading listings from the same database.
## Affects      all of docs/product/prd.md; every specs/<capability>/spec.md
