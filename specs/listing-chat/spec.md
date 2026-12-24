# Listing by chat
Source: prd.md CLS-001 to CLS-010
Related ADRs: ADR-0006 (fields by type), ADR-0010, ADR-0011
Owners and brokers add a property for sale or rent in WhatsApp. The first part of OWN-01–14, BRK-01–04 and SON-01–11; what is not here yet is listed at the end.
The same rules, photo checks and admin review as the web form (LST-*, MNG-*) apply, because the same code runs.
## CLS-001 Start
### Scenario: from the menu
- WHEN a person with an approved account picks Sell or Rent out
- THEN the questions begin; "I'm a broker or builder" first asks sale or rent
### Scenario: not approved, or approval taken away half-way
- THEN the bot says so and nothing more is changed (AUTH-011)
### Scenario: only this type's questions
- THEN a plot is never asked about bedrooms, and a sale never about rent or deposit; the rules come from the database, as on the web
### Scenario: Hindi
- THEN every question works in Hindi, with Hindi digits; property details people read later (title, locality) stay in English
## CLS-002 One question at a time, never lost
### Scenario: saved
- THEN every answer is saved in the draft at once; the draft also shows on the web
### Scenario: come back
- WHEN the person returns after `menu`, days or a restart
- THEN they are asked "Carry on" or "Start a new one"; answered and skipped questions are not repeated
### Scenario: back
- WHEN the person types `back` (पीछे)
- THEN the last answer is undone and its question asked again, as many times as needed; photos already sent stay
### Scenario: wrong answer
- THEN the bot says what is wrong, in the web form's words, and asks again; nothing is saved
## CLS-003 Place
### Scenario: location pin
- THEN city, locality and PIN code are filled from it when the map knows them; what is missing is asked
### Scenario: no pin
- THEN city, locality, address and PIN code are asked and the pin is placed from the address (LST-018); if that fails the location is needed
### Scenario: spelling
- THEN small spelling mistakes are understood; when several localities fit, the person chooses from a list
### Scenario: finished or removed elsewhere
- WHEN the draft was published or deleted on the web in the meantime
- THEN the chat stops and says so
## CLS-004 Details and money in everyday words
### Scenario: numbers
- THEN "42 lakh", "1.2 cr", "18k", "1200 sq ft", "200 gaj", "ground floor", "2 months" (deposit) and "1 Feb" are understood
### Scenario: a plot's area without a unit
- THEN the unit is asked for
### Scenario: no price
- THEN "on request" is refused; an amount that looks too small is asked again
### Scenario: other charges
- THEN all other charges, with a broker's brokerage, are given in one message as names and amounts, or "None"
## CLS-005 Photos
### Scenario: album
- THEN one answer comes for the album: how many were added, and why others were not (blurry, already used, wrong kind)
### Scenario: at least 3
- THEN "Done" works only from 3 photos on
### Scenario: video
- THEN the person is told to add it on the web
### Scenario: WhatsApp is slow
- THEN a photo that cannot be fetched is tried again; when it is gone the person is asked to send it again
## CLS-006 Preview
### Scenario: summary
- THEN the bot writes a title and description from the answers and shows the listing with Publish, Change something and Later; nothing is live before Publish
### Scenario: change
- THEN rent, price, deposit, maintenance, available date, title and description can be changed in words; the rest on the web
## CLS-007 A broker needs the owner's yes
### Scenario: request
- THEN the broker gives the owner's name and number and gets a link to pass on, valid 14 days
### Scenario: the owner answers
- WHEN the owner opens it and writes from the number the broker gave
- THEN they see who asks and the listing, and answer yes or no; the broker is told
### Scenario: another number
- THEN it is refused, also when the broker tries it
### Scenario: no yes
- THEN the listing cannot be published in chat
## CLS-008 Publish
### Scenario: clean
- THEN it is live at once
### Scenario: flagged photo or same address
- THEN the reasons are shown and it goes to the team only after a yes (LST-013, LST-020, LST-021)
### Scenario: the person's own listing has this address
- THEN the two are compared in the chat first; it goes to the team as a possible duplicate only after "I checked, send it" (LST-022, LST-024)
### Scenario: another user's listing has this address
- THEN the comparison names only which details are the same or different, never the other listing's owner, reference or values (LST-024, D7)
### Scenario: decision
- THEN the approval, or the reasons for changes, arrive on WhatsApp
## CLS-009 Change a listing in plain words
### Scenario: value
- WHEN the person writes "change rent to 18000" and no question is open
- THEN the bot repeats it, and after a yes it shows on the listing at once; a live listing must stay complete (MNG-004)
### Scenario: sold, rented
- THEN it is hidden at once without a question; "renew" brings it back after the publish checks; when those need the team, the person is asked first (CLS-008)
### Scenario: pause
- THEN "pause" hides it after a yes
### Scenario: several listings
- THEN the bot asks which one, showing only those the change fits
### Scenario: not a change
- THEN a search ("2bhk on rent under 15k") or a question is not taken as one
## CLS-010 My listings
### Scenario: list
- THEN `my listings` shows the latest 10 with their status; choosing a draft or one with changes needed carries on with it; any other shows its details
## Not yet
Voice notes; AI understanding of longer sentences and AI-written descriptions (OWN-08); photos by room and cover choice (OWN-06, OWN-07); rent compared with others (OWN-09); freshness pings (OWN-12);
documents and badges (OWN-13, SON-05); listing card (OWN-14); visit times (OWN-15, SON-07); question pack (SON-06); what the assistant may say about price (SON-08); house rules (TEN-06);
plot approval details and the other missing fields (CHG-010); lease listings (web only).
## Change log
- CHG-012 2026-12-23: first version
