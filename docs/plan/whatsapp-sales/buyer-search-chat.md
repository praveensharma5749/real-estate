# Buyer search by chat
Source: prd.md SBY-01 to SBY-10
Related ADRs: ADR-0001 (strict locality; conflicts with SBY-05), ADR-0010 (chat)
## SBY-01 Ask in your own words
### Scenario: one message
- WHEN a buyer writes "Jagatpura, Jaipur mein flat chahiye, budget 40 lakh, school paas ho"
- THEN city, locality, type, budget and needs are understood without a form
### Scenario: voice note
- THEN it is turned into text first and handled the same; if that fails, the buyer is asked to type
### Scenario: AI not available
- THEN keywords, numbers and the locality list are used instead; the search still works
## SBY-02 At most three more questions
### Scenario: missing details
- THEN the bot asks only for what is missing, one per message, never more than three, most useful first: budget, then type or BHK, then timeline
### Scenario: skip
- THEN every question can be skipped; purpose, loan need and family needs are kept when the buyer mentions them
## SBY-03 Saved profile
### Scenario: change it
- WHEN the buyer writes "budget 45 lakh now"
- THEN the saved search changes and new results follow; other details stay
## SBY-04 Results
### Scenario: up to five
- THEN the first message is a list of up to five homes (name and price); choosing one sends its card
### Scenario: card
- THEN the card has a photo and all five details: total cost, legal badge, seller label (Owner, Broker, Builder), key distances marked approximate, and a one-line reason
### Scenario: private details
- THEN the exact address, map pin and seller's number are never in a result (BR-004)
### Scenario: only live homes
- THEN drafts, listings in review, sold and booked units never appear
## SBY-05 Fewer than three matches
### Scenario: suggestions [NEEDS CLARIFICATION: ADR-0001 says strict locality]
- THEN the matches found are shown first, then nearby localities, slightly different budgets or other types, ranked by fit and clearly labelled as outside the search
### Scenario: nothing at all
- THEN the buyer is offered an alert; the bot never pretends something matches
## SBY-07 Compare
### Scenario: link
- WHEN the buyer picks up to four homes to compare
- THEN they get a link that opens the comparison on the web (cost, area, price per sq ft, distances, legal status, possession)
## SBY-08 Shortlist
### Scenario: share
- THEN "Save" keeps a home; "Share my shortlist" gives a link family can open without signing up; it shows no personal data and can be switched off
## SBY-09 Alerts
### Scenario: opt-in
- THEN new matches and price drops are sent only after a yes to alerts for that search, at most one combined message a day (NTF-007)
## SBY-10 Who is selling
### Scenario: filter
- THEN "Owner only", "Builder only" or "Include brokers" works in chat as on the web
## Not in chat
SBY-06 (map, list and filters) is a web requirement.
## Change log
- CHG-010 2026-12-23: first version
