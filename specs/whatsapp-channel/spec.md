# WhatsApp channel
Source: prd.md WAC-001 to WAC-010
Related ADRs: ADR-0010 (contacts, two IDs, outbox, pg-boss)
The channel is the only code that knows WhatsApp's formats. The conversation engine sees one internal format.
## WAC-001 Webhook set-up check
### Scenario: Meta checks the address
- WHEN Meta calls GET /webhooks/whatsapp with mode `subscribe` and our verify token
- THEN the answer is the challenge text it sent
### Scenario: wrong token
- THEN the answer is 403; the token is never written to the logs
## WAC-002 Only Meta can post messages
### Scenario: valid signature
- WHEN POST /webhooks/whatsapp carries an `X-Hub-Signature-256` that matches the exact body and our app secret
- THEN it is accepted
### Scenario: missing, wrong or altered
- THEN the answer is 401 and nothing is stored
### Scenario: another number
- WHEN the event is for a phone number ID that is not ours
- THEN it is answered 200 and ignored
## WAC-003 Save first, work later
### Scenario: normal case
- WHEN a message arrives
- THEN the raw message is saved, Meta gets 200, and the reply is worked out in the background
### Scenario: the server stops before replying
- THEN after a restart the saved message is processed and answered; nothing is lost
### Scenario: unknown or broken content
- THEN Meta still gets 200 (so it does not resend for ever) and nothing breaks
## WAC-004 No double handling
### Scenario: Meta sends the same message twice
- THEN it is processed once and answered once
## WAC-005 One internal format
### Scenario: kinds of message
- THEN text, button choice, list choice, location pin, photo, document, video, voice note and shared contact each become the matching internal input; a sticker or unknown kind becomes "unsupported"
### Scenario: reactions and system notices
- THEN they never get a reply
### Scenario: chat started from an ad
- WHEN the first message carries ad details
- THEN the ad's source, ID and headline are kept on the contact (first ad only)
## WAC-006 Who is writing
### Scenario: both IDs
- THEN the contact stores Meta's user ID and the phone number
### Scenario: no phone number
- WHEN the event has only Meta's user ID
- THEN the contact is found or created by that ID and replies are sent to it
### Scenario: number known first, ID later
- THEN it stays one contact
### Scenario: a phone number that now belongs to someone else
- WHEN a known number arrives with a different user ID
- THEN a new contact is created, and the old one loses the number but keeps its own chat
### Scenario: a person changes their number
- WHEN Meta sends the "user changed" notice
- THEN the same contact gets the new ID and number
## WAC-007 In order, with retries
### Scenario: several quick messages
- THEN one person's messages are handled one at a time, in the order received; different people do not wait for each other
### Scenario: a message cannot be processed
- THEN it is tried 5 times within about a minute; after that it is marked failed, the person is asked to send it again, and later messages go on
### Scenario: Meta is down or says "slow down"
- THEN the saved reply is tried 5 times over about 13 minutes, in order; an answer that can never work (for example, not a WhatsApp number) is marked failed at once
## WAC-008 Sending within WhatsApp's limits
### Scenario: buttons and lists
- THEN at most 3 buttons (titles up to 20 characters) or 10 list rows (titles up to 24, descriptions up to 72); body up to 1,024 characters with buttons or a list and 4,096 for plain text. Anything longer is an error found by tests, never silently cut
## WAC-009 Delivery status
### Scenario: sent, delivered, read
- THEN the message shows the furthest status, even when Meta's updates arrive out of order
### Scenario: failed
- THEN the status, Meta's error code and text are kept, and its cost becomes 0
## WAC-010 Settings, privacy and keeping times
### Scenario: not set up
- WHEN no WhatsApp settings exist and this is not production
- THEN local mode: replies are recorded and shown in the log, nothing is sent; `pnpm bot:chat` talks to the bot from a terminal
### Scenario: production without settings
- THEN the bot is off and its address answers 404
### Scenario: only some settings
- THEN the API refuses to start and names the missing ones
### Scenario: logs
- THEN logs never hold message text or a full phone number (last 4 digits only); local mode shows its own replies
### Scenario: keeping times
- THEN raw events are deleted after 7 days [ASSUMPTION B1]; chat messages 12 months after the person's last message
## Change log
- CHG-009 2026-12-23: first version
