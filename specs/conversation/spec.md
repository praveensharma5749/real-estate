# Conversation engine
Source: prd.md CNV-001 to CNV-009
Related ADRs: ADR-0010
A flow is a list of steps. A step has one question, the answers it accepts, and the next step.
## CNV-001 First message and menu
### Scenario: hello
- WHEN someone writes for the first time, or after finishing a flow
- THEN they get a list message: Rent out, Find a rental, Sell, Buy, I'm a broker or builder, हिन्दी / English
### Scenario: the first message already says what they want
- WHEN it is "I want to sell my flat" or "flat kiraye par dena hai"
- THEN the menu is skipped and that choice is taken
### Scenario: unclear or two choices at once
- THEN the menu is shown
## CNV-002 One question at a time, saved after every step
### Scenario: resume
- GIVEN a person answered the first question
- WHEN they write again hours later, or after the server restarted
- THEN the bot goes on from the same step
### Scenario: one question
- THEN no message asks more than one question
### Scenario: answer not understood
- THEN the same question is asked again with its buttons, after "Sorry, I didn't get that."
### Scenario: many messages at once, such as a photo album
- THEN "Sorry" is sent once, not once per photo
## CNV-003 Commands at every step
### Scenario: normal case
- THEN `menu`, `help`, `stop`, `start`, `agent`, `login`, `my listings`, `my data` and `delete me` work at every step, in any letter case, and in Hindi (मेनू, मदद, बंद, शुरू, एजेंट, लॉगिन, मेरी लिस्टिंग, मेरा डेटा, मेरा डेटा हटाओ)
### Scenario: the current question
- THEN `menu` starts again, and `delete me` and `my listings` ask their own question; every other command leaves the current question open
### Scenario: inside a sentence
- WHEN a sentence only contains such a word ("please help me sell")
- THEN it is not a command
## CNV-004 Privacy notice and age
### Scenario: before anything is collected
- WHEN a person picks what they want and has not agreed yet
- THEN they see a short notice (what we keep, why, how to delete it) with "Agree, I'm 18+" and "No thanks"
### Scenario: agree
- THEN consent to the notice and the 18+ confirmation are stored with time, wording version and language; it is not asked again
### Scenario: no
- THEN the flow stops politely and no answers are kept; the menu is still there
### Scenario: new wording
- WHEN the notice version changes
- THEN people are asked again
## CNV-005 Alerts choice
### Scenario: separate question
- THEN after the notice, "May we message you about your listings, visits and searches?" is its own Yes / No question, asked once
### Scenario: stop
- WHEN the person sends `stop`, or taps "Stop updates" on any message
- THEN alerts are off at once and waiting notifications are cancelled; chat replies still work; `start` turns alerts on again
## CNV-006 Where each choice leads today
### Scenario: rent out, sell, broker
- THEN a person with no account signs up in the chat (CAC-001); where chat sign-up is off they get the web app's address and are told the team checks each new account first (AUTH-004)
- AND a person whose account is waiting or not approved is told so (CAC-006); an approved one starts the listing in chat (CLS-001)
### Scenario: find a rental, buy
- THEN they are told search is not open yet; no promise of a date
## CNV-007 My data and delete me
### Scenario: my data
- THEN the person sees what we hold: number (last 4 digits), name, language, consents with dates, number of messages
### Scenario: delete me
- WHEN they confirm "Yes, delete"
- THEN they get one last message and then their contact, messages, answers, consents and notifications are deleted. An account with a password is not touched, and the message says so; an account made in chat goes too (CAC-006)
### Scenario: no
- THEN nothing is deleted
## CNV-008 Agent
### Scenario: team email set
- WHEN a person sends `agent`
- THEN the team gets an email with their name, number and last message, and the person is told; again within an hour sends no second email
### Scenario: no team email, or the email fails
- THEN the person is told nobody can be reached right now; the bot never claims a person was told when they were not
## CNV-009 Language, abuse and secrets
### Scenario: Hindi
- WHEN the first message is in Devanagari, or the person picks हिन्दी
- THEN the bot speaks Hindi; the choice is remembered. Other languages come later
### Scenario: too many messages
- WHEN one person sends more than 30 messages, or 60 photos, in a minute [ASSUMPTION B2]
- THEN they get one "please slow down" and further messages in that minute are ignored
### Scenario: blocked
- WHEN the contact is on the block list
- THEN nothing is answered
### Scenario: secret answers
- WHEN a step is marked secret (for example an e-Aadhaar password, later)
- THEN the answer is not kept: it is never written to the messages or the session, and the raw event is emptied as soon as it is handled or given up on
## Change log
- CHG-009 2026-12-23: first version
- CHG-012 2026-12-23: CNV-003 my listings; CNV-006 listing in chat; CNV-009 photo limit
- CHG-011 2026-12-23: CNV-006 sign-up in chat; CNV-007 chat accounts are deleted too
