# Site visits
Source: prd.md SVS-01 to SVS-07, SGR-04
Related ADRs: ADR-0010 (notifications)
## SVS-01 Book
### Scenario: free slot
- THEN the buyer picks from the seller's free slots; the slot is held at once and not offered again
### Scenario: two buyers, one slot
- THEN one gets it; the other is offered the next free ones
### Scenario: confirmation
- THEN both get date and time; the buyer also gets the exact map pin and who they will meet. This is the only time the pin is shown (changes BR-004)
### Scenario: change or cancel
- THEN either side can, the other is told, and the slot opens again
## SVS-02 Reminders
### Scenario: one day and two hours before
- THEN both sides get them; the two-hour one is urgent (NTF-003) and neither is sent once the visit has begun
### Scenario: booked late
- THEN reminders whose time has passed are left out
### Scenario: alerts are off
- WHEN a buyer who said no to alerts books
- THEN the bot asks once whether visit reminders are fine; without a yes none are sent
## SVS-03 Several visits in a day
### Scenario: plan
- THEN the buyer can get one route with times and travel estimates, by road only
## SVS-04 Did it happen
### Scenario: both confirm
- THEN "Visit done" from both sides completes it, in chat or on the web; the buyer says whether it matched the listing
### Scenario: did not match
- THEN the listing goes to the admin
## SVS-05 What next
### Scenario: after the visit
- THEN the buyer is asked "Interested", "Need time" or "Not for me", and the seller sees it on the lead; "Not for me" stops follow-ups (SLD-10)
## SVS-06 Follow-ups by template
### Scenario
- THEN after 24 hours only approved templates to people who agreed, each with "Stop updates" (built: NTF-001, NTF-002)
## SVS-07 Morning summary
### Scenario: something to say
- THEN each seller gets new leads, today's visits and follow-ups due, after quiet hours
### Scenario: nothing new
- THEN no message is sent [ASSUMPTION B10]
## SGR-04 Fewer no-shows
### Scenario: confirm
- THEN the one-day reminder asks the buyer "Coming" or "Can't make it"; the answer goes to the seller
### Scenario: pick-up
- THEN a buyer can ask for a pick-up, which the builder accepts or declines
### Scenario: rate
- THEN no-shows are counted per project
## Change log
- CHG-010 2026-12-23: first version
