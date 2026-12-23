# Landing page
Source: prd.md LND-001 to LND-003
Related ADRs: ADR-0007 (design system)
## LND-001 Sections
### Scenario: visitor opens /
- THEN they see: navigation with logo, Login and Register; hero with headline, imagery and calls to action; what the platform does; highlights; benefits for sellers; benefits for brokers; how it works in steps; a final call to action; footer
## LND-002 Responsive, no buyer features
### Scenario: phone width 390 px
- THEN the layout fits without horizontal scrolling and the menu collapses
### Scenario: no listings
- THEN the page shows no property search and no property listings
## LND-003 Only true numbers
### Scenario: highlights
- THEN any numbers shown (e.g. cities supported, property types) are read from master data; no invented user counts or reviews
## Change log
- CHG-002 2026-12-23: first version
