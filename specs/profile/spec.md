# Profile
Source: prd.md PRF-001 to PRF-004
Related ADRs: ADR-0005
## PRF-001 Edit profile
### Scenario: broker updates business details
- WHEN a broker changes agency name and business address
- THEN they are saved and shown on next load
### Scenario: mobile already used by someone else
- THEN the change is refused
## PRF-002 Change email needs the current password
### Scenario: wrong current password
- THEN the email is not changed
## PRF-003 Change password
### Scenario: normal case
- WHEN the current password is right and the new one is valid
- THEN it changes and other sessions end (AUTH-008)
## PRF-004 Delete account
### Scenario: normal case
- WHEN the user types their password and confirms
- THEN the account, its listings, images and documents are deleted and the user is logged out
## Change log
- CHG-002 2026-12-23: first version
