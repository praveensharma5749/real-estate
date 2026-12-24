# Builder projects and inventory
Source: prd.md SBL-01 to SBL-10, SLG-03
Related ADRs: ADR-0010 (chat); a builder and project ADR is needed first
Set-up and uploads are on the web; only the parts marked **chat** run in WhatsApp.
## SBL-01 Builder registration
### Scenario: register
- THEN a builder gives company details, GST number and authorised signatory, and waits for approval like any account (AUTH-004)
### Scenario: RERA
- WHEN a project needs registration and has no valid RERA number
- THEN it cannot be published
## SBL-02 Project page
### Scenario: shared details
- THEN location, approvals, RERA number and link, amenities, specifications, possession date, status, brochure, plans, photos and video are entered once and every unit shows them
## SBL-03 Unit upload
### Scenario: Excel or CSV
- THEN each row creates or updates one unit (tower, floor, number, type, areas, facing, base price, PLC, status); errors are shown by row before anything is saved
### Scenario: Google Sheets
- THEN the builder uploads a download or gives a published CSV link
## SBL-04 Price lists and payment plans
### Scenario: new list
- THEN it is a new version; the assistant quotes it within five minutes; older versions stay readable and are never quoted
## SBL-05 Unit status by message (**chat**)
### Scenario: one unit
- WHEN an authorised team member writes "A-1203 booked"
- THEN that unit is Booked, is gone from search and the assistant at once, and the bot repeats what it changed with "Undo"
### Scenario: several units
- WHEN they write "A-1203, A-1204 sold"
- THEN the bot lists the units found and asks to confirm before changing them
### Scenario: not found, or in two projects
- THEN nothing changes; the bot asks which project, or shows the closest unit numbers
### Scenario: not allowed
- WHEN the sender is not on that builder's team
- THEN nothing changes and the message is treated like anyone else's
## SBL-06 Team and lead routing
### Scenario: rule
- THEN the builder chooses per project: by project, by tower, round robin or by language; every lead has exactly one owner
## SBL-07 Approved brokers
### Scenario: approve
- THEN only brokers the builder approved can list the project's units and see its live inventory and prices
## SBL-08 Commission is private
### Scenario: buyers
- THEN commission never appears to buyers or in anything sent to an AI service
## SBL-09 Project question pack (**chat** or web)
### Scenario: once per project
- THEN one set of answers (loan banks, maintenance, water, power, possession, cancellation, GST) serves every unit
## SBL-10 Offers with dates
### Scenario: live only
- THEN the assistant mentions an offer only between its start and end dates, India time
## SLG-03 No leads before RERA
### Scenario: unregistered project
- WHEN a project that needs registration has none
- THEN it takes no enquiries, visits or "expressions of interest", and "pre-launch" offers are blocked
## Change log
- CHG-010 2026-12-23: first version
