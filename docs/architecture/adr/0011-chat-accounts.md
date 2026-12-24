# ADR-0011: Chat accounts with a verified number and no password
Status: Proposed        Date: 2026-12-23
## Context      People list by chat (CHG-012) but `users` needs an email and a password (ADR-0005). Affects CAC-*, AUTH-*, PRF-*.
## Options
**What a chat account needs**
1. Ask for email and password in chat. Con: a password typed in a chat; most drop out.
2. Mobile number confirmed by an SMS code typed in the chat; email and password empty (user, 2026-12-23). Pro: short. Con: needs an SMS service.
**Sending the SMS**
1. Firebase phone authentication (named in the technical design). Con: its send call wants proof from an app or a web page (reCAPTCHA or device token); a chat has neither.
2. An Indian SMS service called from the API. Pro: works from chat. Con: paid, and the company must register on the telecom DLT system first.
**A number that already has a web account**
1. Link it after the code. Con: web sign-up never verified the number, so a typing mistake there would hand that account to a stranger.
2. Link only when the signed-in web account confirms.
## Decision     Option 2 in all three. The SMS service sits behind a small interface; none is chosen yet, so chat sign-up works in development and stays off in production until one is. Signing in to the web from chat uses a one-time link.
## Consequences `users.email` and `users.password_hash` can be empty; code that reads them must allow it. A chat account can set neither on the web yet. An SMS code proves the number typed; for the WhatsApp number itself it proves what WhatsApp already did.
## Affects      CAC-001..006, AUTH-003, AUTH-005, PRF-002..004, CNV-006, CNV-007; specs/chat-accounts, specs/conversation
