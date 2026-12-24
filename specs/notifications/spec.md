# Notifications
Source: prd.md NTF-001 to NTF-008
Related ADRs: ADR-0010
Every message we start ourselves goes through this one service. Replies to a person's own message do not.
## NTF-001 Free message, template or nothing
### Scenario: within 24 hours of the person's last message
- THEN a normal message goes out
### Scenario: later than that
- THEN the approved template for that notification goes out in the person's language, or in English if only that one is approved
### Scenario: no approved template
- THEN nothing is sent and the reason is recorded
## NTF-002 Only with permission
### Scenario: alerts not accepted, stopped, or contact blocked
- THEN nothing is sent and the reason is recorded; this is checked at sending time, not only when it was planned
### Scenario: way out
- THEN every notification carries a "Stop updates" button
## NTF-003 Quiet hours
### Scenario: night
- WHEN it is between 9 pm and 8 am India time [ASSUMPTION B3]
- THEN the notification waits until 8 am, unless marked urgent
### Scenario: too late
- WHEN a notification has a time after which it is useless (a visit reminder once the visit has begun) and that time passes while it waits
- THEN it is not sent and the reason is recorded
## NTF-004 Every message has a category and a cost
### Scenario: service messages
- THEN the first 1,000 sent in a calendar month cost ₹0, later ones the service rate
### Scenario: templates
- THEN each costs the rate of its category
### Scenario: rates
- THEN rates are a table with start dates (from 1 Oct 2026: service, utility and authentication ₹0.115, marketing ₹0.8631, before 18% GST), so a price change needs no code
## NTF-005 Meta's daily limit
### Scenario: limit reached
- GIVEN 250 different people were sent a template in the last 24 hours (a setting)
- WHEN a notification needs a template for another person
- THEN it waits an hour and tries again; people already in the 250 are not held back
## NTF-006 Once only
### Scenario: planned twice
- WHEN the same event asks for the same notification twice
- THEN one message is sent
## NTF-007 One marketing message a day
### Scenario
- WHEN a person already got a marketing notification today
- THEN the next one waits until tomorrow
## NTF-008 Template list
### Scenario: wording
- THEN every template has English and Hindi wording inside Meta's rules (numbered values in order, not first or last in the text, up to 1,024 characters), written to docs/whatsapp-templates.md for submission
### Scenario: status
- THEN a template counts as approved only when its row in `wa_templates` says so; all start as not submitted
## Change log
- CHG-009 2026-12-23: first version
