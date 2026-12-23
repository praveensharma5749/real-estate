# Accounts and authentication
Source: prd.md AUTH-001 to AUTH-010
Related ADRs: ADR-0005 (password auth)
## AUTH-001 Register as Seller or Broker
### Scenario: seller registers
- GIVEN no account uses priya@example.com or 9876543210
- WHEN a visitor registers as Seller with name, that email and mobile, a valid password twice, terms accepted and 18+ confirmed
- THEN a Seller account exists, the consent and its time are recorded, and the user lands on the dashboard logged in
### Scenario: passwords differ / terms not accepted / under-18 not confirmed
- THEN registration is refused with a message on the field
## AUTH-002 Broker business details
### Scenario: broker registers
- WHEN a visitor registers as Broker with agency name, business address, city and business phone
- THEN a Broker account and its business profile exist; RERA number and business email are optional
### Scenario: missing agency name
- THEN registration is refused with "Agency or company name is required"
## AUTH-003 Unique email and mobile; strong password; hashing
### Scenario: duplicate
- WHEN the email (any letter case) or mobile is already used
- THEN registration is refused saying which one is taken
### Scenario: weak password
- WHEN the password is "password" or "12345678"
- THEN it is refused: at least 8 characters with a letter and a number
### Scenario: stored safely
- THEN the database holds only a salted hash, never the password
## AUTH-004 Account approval (changed by CHG-006; was: no approval)
### Scenario: new account waits
- WHEN registration succeeds (seller or broker)
- THEN the user is logged in and lands on the dashboard, the account is **Pending**, and it appears in the admin's accounts queue (ADM-005)
### Scenario: approved
- WHEN the admin approves the account
- THEN the user can use every Phase 1 feature
### Scenario: not approved
- WHEN the admin rejects the account with a reason
- THEN the account is **Not approved**; the user can still log in and sees "Your account is not approved" with the reason
### Scenario: existing accounts
- GIVEN accounts registered before CHG-006
- THEN they start as Pending and need approval too
## AUTH-011 What a Pending or Not approved user can do (CHG-006)
### Scenario: everything disabled
- GIVEN a Pending or Not approved account
- WHEN the user tries to add, edit, publish, activate, deactivate, mark sold/rented or delete a listing, or upload a photo, video or document
- THEN the buttons are disabled with the account message, and the API refuses with 403 "Your account is not approved yet" (or "Your account is not approved")
### Scenario: still allowed
- THEN the user can log in and out, see their dashboard and their existing listings (read only), and use Account to change their password [ASSUMPTION]
## AUTH-005 Login with email or mobile
### Scenario: by mobile
- WHEN the user logs in with 9876543210 (or +91 98765 43210) and the right password
- THEN they are logged in
### Scenario: wrong password
- THEN the message is "Email/mobile or password is incorrect" for wrong password and unknown user alike
## AUTH-006 Too many failed logins
### Scenario: lockout
- WHEN 10 logins for one account fail within 15 minutes
- THEN the next attempt is refused for 15 minutes even with the right password
## AUTH-007 Forgot password by email
### Scenario: normal case
- WHEN a user asks to reset with their email
- THEN an email with a link arrives; the link works once, within 30 minutes, and sets a new password
### Scenario: unknown email
- THEN the screen says the same "If an account exists, we sent a link" and no email is sent
### Scenario: used or expired link
- THEN it is refused with "This link has expired. Request a new one."
## AUTH-008 Other sessions end after a password change or reset
### Scenario
- GIVEN the user is logged in on two devices
- WHEN they reset or change the password on one
- THEN the other device is logged out
## AUTH-009 Sessions
### Scenario: keep me signed in
- WHEN "Keep me signed in" is ticked the session lasts 30 days, else 7 days; logout ends it at once
## AUTH-010 Protected pages and APIs
### Scenario: not logged in
- WHEN a visitor opens /dashboard or any listing API
- THEN the page sends them to login (and back afterwards); the API answers 401
## Change log
- CHG-001 2026-12-22: v1 WhatsApp login (removed)
- CHG-002 2026-12-23: rewritten for Phase 1 password login
- CHG-006 2026-12-23: AUTH-004 account approval by the admin; AUTH-011 limits while not approved
