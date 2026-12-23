# ADR-0001: WhatsApp search stays strictly inside the named locality
Status: Accepted        Date: 2026-12-22
## Context      The v1 request says "Search only within the location specified by the user. Do not recommend properties from other localities or cities." The earlier draft constitution (specs-r1, rule 6 "No empty search") says an empty search should suggest nearby areas. The two conflict. Affects WAS-003, WAS-005.
## Options
1. Strict locality (v1 request). Pro: exactly what the buyer asked for; simple; no map/distance data needed. Con: many "no matches" while inventory is small.
2. Nearby suggestions when empty (draft constitution). Pro: fewer dead ends. Con: goes against the v1 request; needs distance data (OSRM/PostGIS places).
3. Strict, but offer "search nearby?" as a button the buyer must tap. Pro: buyer stays in control. Con: still a v1 scope addition.
## Decision     Option 1 for v1, because the v1 request states it explicitly. Option 3 can be added later through /change.
## Consequences Simple search; honest empty results. Low inventory will show "no matches" often. The draft constitution rule 6 does not apply to v1.
## Affects      WAS-003, WAS-004, WAS-005; specs/whatsapp-search/spec.md
