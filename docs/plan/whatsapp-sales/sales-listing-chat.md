# Selling a property by chat
Source: prd.md SON-01 to SON-11, SLG-01, SLG-02, SLG-07, SRO-01, SRO-02
Related ADRs: ADR-0006 (fields by type), ADR-0010 (chat)
Owners and brokers list a property for sale in WhatsApp. Shares its photo, location and preview steps with owner rental listing (OWN).
## SON-01 Rent or sell
### Scenario: choice
- WHEN a person picks Sell in the menu, or says it in their first message
- THEN the sale flow starts without asking again; someone who only says "list my property" is asked "Rent or sell?"
- AND a sale listing never shows or stores rent fields
## SON-02 Type first, then only its questions
### Scenario: plot
- THEN the bot asks plot size, dimensions, facing, road width, corner, approving authority, patta status, land-use conversion, approved layout, boundary wall and loan eligibility, and never BHK
### Scenario: flat
- THEN the bot asks project and tower, floor and total floors, BHK, areas, facing, possession date or age, parking, lift, amenities, maintenance and, where it applies, the RERA number, and never road width
### Scenario: builder floor, villa, house
- THEN the extra questions are entry, roof rights, parking and land share (builder floor); plot and built-up area, floors, facing, road width, corner, age and gated or not (villa, house)
### Scenario: rules live in the database
- THEN which questions a type gets comes from `property_type_fields`, the same as the web form
## SON-03 A price is always a number
### Scenario: words for numbers
- WHEN the seller writes "42 lakh", "1.2 cr" or "4200000"
- THEN the price is saved in whole rupees and read back in lakh or crore
### Scenario: no price
- WHEN the seller writes "price on request" or "call me"
- THEN the bot explains a price is needed and asks again; the listing cannot be published without one
### Scenario: negotiable
- THEN "Is the price negotiable?" is its own question
## SON-04 Every extra cost
### Scenario: costs
- THEN parking, club, PLC, maintenance deposit, GST, and transfer or society charges are asked one at a time, each with "None"
- AND the full purchase cost (SAI-06) can be worked out for every published listing
## SON-05 Legal documents
### Scenario: asked by type
- THEN the bot asks for the papers of that type: sale deed or allotment letter; patta, approved layout and conversion order for plots; the RERA number where registration is required
### Scenario: private
- THEN the file is private (as LST-010) and buyers only ever see its status
### Scenario: later
- WHEN the seller has no papers at hand
- THEN "Later" goes on, and the listing says "Not verified"
## SON-06 Buyer question pack
### Scenario: pack
- THEN the bot asks the questions buyers ask most for that type (15 to 20), each can be skipped, and at least 10 answers are needed to publish
### Scenario: already answered
- THEN a question whose answer is known from earlier steps is filled in, not asked again
### Scenario: use
- THEN the answers become approved facts for the assistant (SAI-01)
## SON-07 Visit times and do not disturb
### Scenario: set once
- THEN the seller gives visit days and hours, and a "do not disturb" window
### Scenario: in the window
- THEN lead cards and questions wait until it ends, even when marked urgent; the assistant keeps answering buyers
## SON-08 What the assistant may say about price
### Scenario: three choices
- THEN the seller picks: fixed; negotiable within a range; or "discuss with me"
### Scenario: the range is secret
- THEN the range is never shown to a buyer and never sent to any AI service; the assistant only ever states the listed price
## SON-09 Broker listing needs the owner's yes
### Scenario: confirmation
- WHEN a broker finishes a listing
- THEN the broker gets a link to pass on; the owner opens it and confirms in our chat; until then the listing is not published
### Scenario: wrong person
- WHEN the link is opened from the broker's own number
- THEN it is refused
### Scenario: RERA project
- WHEN the property is in a RERA-registered project
- THEN the broker's RERA agent number is required and checked by the admin first (STR-03)
### Scenario: approval of the broker
- THEN the broker's account must be Approved (AUTH-011), the same as on the web
## SON-10 Several brokers, one property
### Scenario: same property
- WHEN owner-confirmed brokers list the same property
- THEN the copies are shown together, lowest total cost first, each labelled "Same property, also listed at ₹…"
### Scenario: exclusive
- WHEN the owner makes one broker exclusive
- THEN the other brokers' copies are hidden and those brokers are told
## SON-11 Changes in plain words
### Scenario: normal case
- WHEN the seller writes "price 42 lakh" or "visits only Sunday"
- THEN the bot shows the change, asks to confirm, and it is live within one minute
### Scenario: sold
- THEN "sold" hides the listing at once, without waiting for a confirmation; "renew" brings it back (CLS-009)
### Scenario: token received
- THEN buyers see "Token received"; the listing stays visible and no new visits are offered [NEEDS CLARIFICATION: hide it instead?]
### Scenario: several listings
- WHEN the seller has more than one listing and does not say which
- THEN the bot asks which one
### Scenario: publish rules
- THEN a changed listing still passes the publish checks and flags (MNG-004, LST-020, LST-021)
## SLG-01 Seller identity
### Scenario: owner verified
- WHEN the Aadhaar check (UIDAI offline verification) passes and the name matches the sale deed or patta
- THEN an admin confirms and "Owner verified" shows
### Scenario: name differs
- THEN no badge, and the seller is told why
### Scenario: not open yet
- WHILE our UIDAI registration is not approved, THE BOT does not ask for Aadhaar
## SLG-02 Two people selling the same property
### Scenario: rival claims
- WHEN two sellers who are not owner-confirmed brokers of the same owner list the same property
- THEN the later listing is not published and goes to the admin (as LST-021)
## SLG-07 Power of attorney
### Scenario: label
- THEN the bot asks if the sale is by power of attorney; such listings carry the label, and buyers are told to check its scope and registration
## SRO-01 Price guide
### Scenario: enough listings
- THEN before the price is final the seller sees the range of similar live listings, how many there are and the date
### Scenario: too few
- THEN the bot says there is not enough data; it never invents a range
## SRO-02 Paper checklist
### Scenario: after publishing
- THEN the seller gets the list of papers still missing for that type, in one message
## Change log
- CHG-012 2026-12-23: the first part is built, see specs/listing-chat; SON-11 undo replaced by "renew"
- CHG-010 2026-12-23: first version
