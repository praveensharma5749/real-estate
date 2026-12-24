# Dashboard
Source: prd.md DSH-001 to DSH-002
## DSH-001 Overview
### Scenario: user with listings
- GIVEN a user with 2 active, 1 draft, 1 inactive and 1 sold listing
- WHEN they open the dashboard
- THEN they see "Welcome, <first name>", Total 5, Active 2, Draft 1, Inactive 1, their 5 most recent listings, and an "Add property" action
### Scenario: listings waiting for the admin (CHG-005)
- GIVEN 1 listing In review and 1 with Changes needed
- THEN they are counted under "In review" and "Changes needed", and Changes needed is highlighted with a link to the listing
### Scenario: new user
- THEN all counts are 0 and an empty state invites them to add the first property
## DSH-002 Own data only
### Scenario: another user's listings
- THEN they are never counted or shown
## Change log
- CHG-002 2026-12-23: first version
- CHG-005 2026-12-23: In review and Changes needed counts
- CHG-006 2026-12-23: DSH-004 account status message
- CHG-014 2026-12-24: DSH-004 removed (no account approval, AUTH-004)
