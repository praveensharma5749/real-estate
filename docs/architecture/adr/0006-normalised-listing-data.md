# ADR-0006: Normalised listing data with database-driven field rules
Status: Accepted        Date: 2026-12-23
## Context      The brief asks for a normalised schema and no hard-coded types, amenities, statuses or locations (BR-002), with fields that change by property type (LST-005).
## Options
1. One wide listings table with all fields. Con: what the brief rules out.
2. Entity-attribute-value table for every field. Pro: very flexible. Con: weak validation and hard SQL.
3. Normalised tables by concern (listing, location, specifications, pricing, legal, owner details, images, documents, charges, amenities) plus master tables; a `property_type_fields` table says which detail fields each type shows and requires, and `property_type_purposes` says which purposes each type allows.
## Decision     Option 3. Field names are fixed columns (typed, constrained); which ones apply is data. Validation reads the same rules on server and form (shared package + rules from the API).
## Consequences Adding a property type, amenity, city or locality is data only. Adding a brand-new kind of field needs a migration (rare).
## Affects      LST-003..015, MNG-*, BR-002, BR-003; specs/listings/spec.md
