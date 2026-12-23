# ADR-0003: v1 build choices for local development
Status: Superseded by ADR-0004        Date: 2026-12-22
## Context      v1 runs on one laptop before the Meta WhatsApp app, Gemini key or hosting exist (docs/plan/v1-plan.md). Listers log in through WhatsApp (ACC-002), so without WhatsApp nobody could use the app. Affects ACC-002, WAS-*, ENQ-*, LST-001.
## Options
1. Wait for the Meta app before anything can be tried. Con: nothing can be demonstrated or tested end to end.
2. A local WhatsApp simulator that uses the same message handler, plus small simplifications listed below. Pro: the full flow works today; switching to real WhatsApp is configuration only.
## Decision     Option 2:
(a) **Simulator**: `/dev/whatsapp` page and `/api/v1/dev/*` routes, switched on only when WhatsApp keys are absent and NODE_ENV is not production. Outgoing messages are logged, not sent.
(b) **No pg-boss in v1**: the webhook answers Meta at once and processes the message in the same process. Meta retries undelivered webhooks; duplicates are dropped by message id.
(c) **Map tiles**: OpenStreetMap raster tiles for the lister's map pin during local development. Switch to the Protomaps file (technical design) before going live, since OSM's tile servers are not meant for production traffic.
## Consequences The whole v1 can be demonstrated locally. A crash between answering Meta and finishing processing can lose that one message (acceptable for v1; pg-boss fixes it later). OSM tiles must be replaced before launch.
## Affects      ACC-002, WAS-001, ENQ-003, LST-001; specs/accounts/spec.md, specs/whatsapp-search/spec.md, specs/listings/spec.md
