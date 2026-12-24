# Accounts made in chat
Source: prd.md CAC-001 to CAC-006
Related ADRs: ADR-0011 (accounts without email or password), ADR-0005, ADR-0010
## CAC-001 Sign up in the chat
### Scenario: owner
- GIVEN a person who agreed to the notice and picked Rent out or Sell, with no account linked to this chat
- WHEN they confirm their mobile number with a code (CAC-002) and give their full name
- THEN a Seller account exists with that number, no email and no password, linked to this chat, and it waits for the admin like any other (AUTH-004)
### Scenario: broker
- THEN a broker also gives agency name, business address, city and business phone, as on the web (AUTH-002)
### Scenario: builder
- THEN they are told builder accounts are not open yet; nothing is created
### Scenario: which number
- THEN the bot offers the WhatsApp number they write from, or another Indian mobile number; a foreign or hidden number is asked for
## CAC-002 Code by SMS
### Scenario: right code
- WHEN a 6-digit code is sent by SMS and typed in the chat within 10 minutes
- THEN the number is verified; Hindi digits work too
### Scenario: wrong code
- THEN the tries left are shown; after 5 wrong tries the code is dead and a new one is needed
### Scenario: limits
- THEN at most 3 codes an hour for one chat, and 3 an hour and 6 a day for one number, whichever chat asks
### Scenario: kept safe
- THEN only a hash of the code is stored, and the typed code is not kept (CNV-009)
### Scenario: SMS cannot be sent
- THEN the person is told and can try again; they are never told a code is on its way when it is not
## CAC-003 No SMS service set up
### Scenario: development
- THEN the code is shown in the API log and nothing is sent
### Scenario: production
- THEN sign-up in chat is off and the person gets the web address, as before (CNV-006)
## CAC-004 The number already has an account
### Scenario: web account
- WHEN the verified number belongs to an account with a password
- THEN the person gets a link valid 15 minutes; only after they sign in to that account on the web and press Confirm is the chat linked. Web sign-up does not verify numbers (A2), so a code alone is not enough
### Scenario: someone else opens the link
- WHEN another account opens it
- THEN it is refused
### Scenario: used in another chat
- WHEN the number belongs to a chat account linked to a different WhatsApp user (for example a passed-on number)
- THEN it is not linked; the person is told to ask for a person with `agent`
## CAC-005 Open the web app from chat
### Scenario: login
- WHEN a person whose chat is linked sends `login`
- THEN they get a one-time link valid 10 minutes; the page asks them to press Continue (so link previews do not use it up), and they are signed in for 7 days
### Scenario: used or expired
- THEN "This link has expired. Type login in the chat for a new one."
### Scenario: not linked
- THEN they are told how to get an account
## CAC-006 Approval and leaving
### Scenario: waiting
- WHILE the account is Pending or Not approved
- THEN choosing Sell or Rent out says so (with the admin's reason if not approved) and nothing can be listed (AUTH-011)
### Scenario: decided
- WHEN the admin approves or rejects an account linked to a chat
- THEN the person is told on WhatsApp, if they accept alerts
### Scenario: delete me
- WHEN a person with a chat-made account confirms `delete me`
- THEN the question says the account and its listings go too, and they do, files included. An account that has a password is kept, as before (CNV-007)
## Change log
- CHG-011 2026-12-23: first version
