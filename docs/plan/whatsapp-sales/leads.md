# Leads
Source: prd.md SLD-01 to SLD-10, SCB-05, SDB-03, SGR-01
Related ADRs: ADR-0010 (chat, notifications)
## SLD-01 One seller only
### Scenario: enquiry
- THEN it belongs to that listing's seller; it is never passed or sold to anyone else
## SLD-02 The buyer's number
### Scenario: hidden
- THEN the seller sees the chat and the need, not the number; numbers typed in chat are hidden too
### Scenario: shared
- WHEN the buyer taps "Share my number", or books a visit after being told that booking shares it
- THEN the seller sees it, and the consent is stored for that seller with time and wording
### Scenario: taken back
- THEN the buyer can withdraw it; the seller no longer sees it from then on
## SLD-03 Exactly one owner
### Scenario: unit sold by several brokers
- THEN the builder's choice decides: own team, the broker who listed it, or round robin; inside the builder's team SBL-06 decides
### Scenario: at the same moment
- WHEN two enquiries arrive together
- THEN each still gets exactly one owner
## SLD-04 Who brought the buyer
### Scenario: log
- THEN each introduction is stored with time, who, buyer and project, linked to the one before it, so any change shows; a dispute report can be exported
## SLD-05 Lead card in 60 seconds
### Scenario: new lead
- THEN the seller gets the need, budget, questions asked, visit booked, score (Hot, Warm, Cold) and the reason for the score
### Scenario: score
- THEN it comes from fixed rules on what the buyer said, not from the AI's opinion
### Scenario: do not disturb
- THEN the card waits for the seller's window to end (SON-07)
## SLD-06 Hot lead not opened
### Scenario: remind, then pass on
- WHEN a hot lead is not opened in the builder's time (15 minutes by default) in working hours
- THEN the owner is reminded; after the same time again it goes to a second team member and both are told
### Scenario: single owner
- THEN an individual seller gets the reminder only
## SLD-07 Sellers see only their own
### Scenario: buyer asks about three listings
- THEN each seller sees only the chat about their listing
## SLD-08 One lead per buyer and seller
### Scenario: asks again
- WHEN a buyer asks the same seller again, about the same or another listing
- THEN it is one lead with the full history and the listings asked about [NEEDS CLARIFICATION: the design says one per listing]
## SLD-09 Response times
### Scenario: daily
- THEN the seller sees AI first reply, own reply time and leads missed
## SLD-10 Not interested any more
### Scenario: buyer says so
- THEN the seller is told and follow-ups to that buyer about that seller stop
## SCB-05 Verified buyers for brokers
### Scenario: before a broker gets the lead
- THEN the buyer's number is verified and consent is stored [NEEDS CLARIFICATION: a code typed back in the same WhatsApp chat proves nothing the message itself does not; suggested: "Confirm my number" in chat, and a code by SMS only for web buyers]
### Scenario: fake lead
- THEN a broker can report it; an admin looks within 48 hours
## SDB-03 Follow-ups
### Scenario: due
- THEN the salesperson the lead belongs to gets a WhatsApp reminder; if it cannot be sent, the lead shows "Reminder not sent"
## SGR-01 Where the buyer came from
### Scenario: ads
- THEN Meta ad details from the first message (kept by WAC-005) and the code in a Google ad's ready-made message are saved on the lead; the code is not treated as a search
## Change log
- CHG-010 2026-12-23: first version
