# ADR-0008: Photo checks in the API with sharp; Nominatim for address-to-pin
Status: Accepted        Date: 2026-12-23
## Context      CHG-003 adds duplicate-photo (same user only) and blur checks (LST-016, LST-017) and places the map pin from the typed address (LST-018). ADR-0002 deferred photo checks to a Python media worker (OpenCV, imagehash) and dropped Nominatim. Phase 1 still has no media worker, and typed addresses are private to their owner (BR-004).
## Options
1. Build the Python media worker now (OpenCV blur, imagehash) and self-host Nominatim for India. Pro: exactly the technical design. Con: a new service and runtime, and an all-India Nominatim import needs many GB of disk and hours, before a small feature works.
2. Do both photo checks in the API with `sharp` (already used): a 64-bit difference-hash fingerprint compared with Postgres `bit_count`, and Laplacian-variance sharpness. Use Nominatim through a configurable URL: OpenStreetMap's public server while developing (1 request a second, cached, no user details sent), our own Nominatim before launch. Pro: no new packages or services; same Nominatim API as the design. Con: while developing, typed addresses go to OpenStreetMap's server; the hash and sharpness code is ours to maintain.
3. A paid geocoding/photo API. Con: outside the chosen stack, cost, and photos and addresses leave our systems.
## Decision     Option 2 (approved by the user with CHG-003, 2026-12-23). Thresholds and the geocoder URL are settings.
## Consequences Checks work now with no extra setup. Before launch: point `GEOCODER_URL` at our own Nominatim (public server terms forbid heavy use and BR-004 keeps addresses private). If the media worker is built later, it can take over the checks using the same stored fingerprint and score columns.
## Affects      LST-009, LST-016, LST-017, LST-018, BR-004; specs/listings/spec.md
