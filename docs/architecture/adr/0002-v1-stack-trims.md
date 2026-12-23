# ADR-0002: v1 uses the technical design stack, with three trims
Status: Accepted; trims (a) photo work and (b) Nominatim superseded by ADR-0008        Date: 2026-12-22
## Context      The technical design picks the full stack (see docs/plan/v1-plan.md section 1). v1 runs on one laptop with ~9 GB free disk, and needs only listing, search and enquiry. Affects LST-004, WAS-001..009, ACC-002.
## Options
1. Full stack now (Python media worker, Nominatim, OSRM, Protomaps Rajasthan, Bhashini). Pro: no later migration. Con: many GB of disk and much more setup before any feature works.
2. Same stack minus parts v1 does not use, and `sharp` (Node) for the one image job v1 needs (strip GPS data, resize). Pro: small and fast to set up; everything else stays as designed. Con: image work moves to the Python worker later.
## Decision     Option 2. Trims: (a) `sharp` in the API instead of the Python media worker; (b) no Nominatim/OSRM/OSM places — listers drop a map pin on a small Jaipur map; (c) no Bhashini — Gemini reads Hindi/Hinglish/regional text directly; no voice notes.
## Consequences Faster start; less disk. Duplicate-photo and OCR checks wait for the media worker. Bot replies are English/Hindi only.
## Affects      LST-004, WAS-001, WAS-002; specs/listings/spec.md, specs/whatsapp-search/spec.md
