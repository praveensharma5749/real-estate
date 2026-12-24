# Sales assistant
Source: prd.md SAI-01 to SAI-16, SPR-01, SPR-05, STR-04, STR-06, STR-07, SLG-05, SLN-02, SLN-03
Related ADRs: ADR-0009 (Gemini free tier), ADR-0010 (chat)
Answers buyers about one listing, on behalf of its seller, at any hour.
## SAI-01 Only from facts we hold
### Scenario: known
- THEN the answer uses the listing, live price list and units, the seller's approved answers, legal data on file or map data, read from the database at that moment
### Scenario: not known
- THEN it says so and passes the question on (SAI-10); it never guesses
### Scenario: checked before sending
- WHEN a drafted answer holds a price, number, date, bank or place name that is not in the facts given
- THEN it is not sent; the fixed-text answer or SAI-10 is used instead
## SAI-02 Always labelled
### Scenario: start of a chat about a listing
- THEN the first message begins "AI assistant for [seller]"; asked "are you human?", it says no
## SAI-03 Fast, in the buyer's language
### Scenario: speed
- THEN the median first reply is under 10 seconds, day and night
### Scenario: voice
- WHEN the buyer sent a voice note
- THEN the reply is a voice note too; if that fails, text
## SAI-04 Neighbourhood
### Scenario: nearby places
- THEN each answer names the place and says "about"; a kind of place we have no data for is "I don't have that information"
## SAI-05 Upcoming infrastructure
### Scenario: sourced only
- THEN a planned metro or road is mentioned only from the admin's source list, with the source
## SAI-06 Full cost and EMI
### Scenario: cost
- THEN the answer says "estimate" and lists its parts: price, GST, stamp duty, registration, parking, club, PLC, deposits
### Scenario: a part is missing
- THEN it says which part is not included
### Scenario: arithmetic
- THEN totals and EMI are worked out in code, never by the AI
## SAI-07 Never negotiates or promises
### Scenario: discount, guarantee, legal or tax advice
- THEN it declines politely and tells the seller
## SAI-08 Learns what the buyer needs
### Scenario: during chat
- THEN budget, timeline, own use or investment, loan need, who decides and current city are kept when mentioned; at most one such question follows an answer
## SAI-09 Books a visit
### Scenario: free slots
- THEN only free slots are offered; booking follows SVS-01
## SAI-10 Passes on what it cannot answer
### Scenario: ask the seller
- THEN the buyer is told, with the seller's usual reply time; the seller gets the question with a short summary, by template when their 24-hour window is closed
### Scenario: the answer comes
- THEN the buyer gets it, and the seller can save it for later buyers
## SAI-11 Honest about legal status
### Scenario: status
- THEN it gives the RERA number and link, approvals on file, the badge level and what is not verified
### Scenario: "approved" (STR-04)
- THEN the word is used only when the admin verified it, and never for a plot on unconverted agricultural land
### Scenario: note (STR-06)
- THEN every legal answer ends "Please verify documents with a lawyer before payment"
### Scenario: contract clauses (SPR-05)
- THEN it never calls a clause "safe"
## SAI-12 Money before a visit
### Scenario: token, booking amount or visit pass (STR-07)
- THEN it warns the buyer and offers "Report a scam", which hides the listing at once until an admin looks
### Scenario: any payment question (SLG-05)
- THEN it first says to check original papers and the encumbrance record at the sub-registrar office
## SAI-13 Property only
### Scenario: off topic
- THEN a short polite refusal and the menu
## SAI-14 No personal data to the AI
### Scenario: before every call
- THEN names, phone numbers, email, Aadhaar, PAN, house numbers, the seller's price range (SON-08) and commission (SBL-08) are removed; documents are never sent
### Scenario: log
- THEN AI logs hold the cleaned text only
## SAI-15 The seller can take over
### Scenario: see
- THEN the seller can read every AI chat about their listing
### Scenario: step in
- WHEN the seller replies
- THEN the buyer sees it as from the seller, and the assistant is silent in that chat from the next message until the seller hands back or 12 hours pass without a reply [ASSUMPTION B8]
### Scenario: numbers stay hidden
- THEN messages go through our number; neither side sees the other's
## SAI-16 Tone and selling points
### Scenario: allowed
- THEN a builder can set the tone and add selling points, which an admin approves before use [ASSUMPTION B9]
### Scenario: blocked
- THEN claims not in the data, "guaranteed returns" and "100% approved" are refused
## SPR-01 Promise record
### Scenario: saved
- THEN every statement to a buyer about price, offers, possession, amenities or specifications, by the assistant or the seller, is added to a record nobody can change
### Scenario: download
- THEN the buyer can get it as a PDF with times and a code anyone can check
### Scenario: delete me
- WHEN the buyer deletes their data
- THEN the record stays for 3 years without their name and number, and the `delete me` question says so (changes CNV-007)
## SLN-02 Loan check
### Scenario: before a visit
- THEN a buyer can give income, EMIs, age and down payment for an estimated loan range and EMI with its assumptions; the inputs are not shown to the seller
## SLN-03 Loan warning
### Scenario: unlikely to get a loan
- WHEN land is not converted or approvals are missing
- THEN the first answer about loans says so
## Every week
A person reads a sample of chats (SNF-04).
## Change log
- CHG-010 2026-12-23: first version
