# Admin review
Source: prd.md ADM-001 to ADM-004, BR-001, BR-005
Related ADRs: ADR-0009 (admin accounts, review)
## ADM-001 Admin login
### Scenario: sign in
- WHEN the admin opens /admin/login and enters username `admin` and the admin password
- THEN they see the review queue; the session is separate from seller/broker sessions
### Scenario: wrong password and lockout
- WHEN the password is wrong
- THEN "Username or password is incorrect"; after 10 failures in 15 minutes the login is locked as for users (AUTH-006)
### Scenario: sellers and brokers
- WHEN a seller or broker session calls an admin page or API
- THEN the answer is "Please log in" (401) or a redirect to /admin/login; and an admin session cannot use seller/broker pages
### Scenario: no sign-up
- THEN there is no way to register an admin; the account comes from the settings (local default `admin` / `12345678`), and the API refuses to start in production with the default password
## ADM-002 Review queue
### Scenario: list
- WHEN there are listings In review
- THEN the admin sees them oldest first with reference, title, owner role (Seller / Broker), city, submitted time and reason chips (AI flag, Same address, Check could not run); filter by reason; count shown
### Scenario: review page
- WHEN the admin opens one
- THEN they see the full listing (all photos, the video, documents, location and map pin), each flagged item marked with its reason, and for "Same address" the two listings side by side with differing details highlighted
### Scenario: other statuses
- THEN the admin can also list Changes needed and recently approved listings (read only)
## ADM-003 Approve or reject
### Scenario: approve
- WHEN the admin approves an In review listing
- THEN it becomes Active (published now) and the owner sees it as Active
### Scenario: reject
- WHEN the admin rejects it, choosing one or more reasons ("Images are not correct", "Images or video look AI-generated", "Duplicate listing", "Details look wrong") and/or typing a note
- THEN a reason is required; the listing becomes Changes needed and the owner sees the reasons and note
### Scenario: already decided
- WHEN the listing is no longer In review (decided by another admin tab or changed by the owner)
- THEN the action is refused with "This listing is no longer waiting for review"
## ADM-004 Review history
### Scenario
- THEN every submission and decision is recorded with time, who (owner or admin), the reasons and the note, and shown on the review page
## ADM-005 Accounts queue (CHG-006)
### Scenario: new registrations
- WHEN a seller or broker registers
- THEN the admin sees them under Accounts → Pending, oldest first, with name, role, email, mobile, registration time and, for brokers, agency, business address, city, phone and RERA number; the Pending count is shown
### Scenario: other lists
- THEN the admin can also list Approved and Not approved accounts
## ADM-006 Approve or reject an account (CHG-006)
### Scenario: approve
- WHEN the admin approves a Pending or Not approved account
- THEN it becomes Approved and the user can use everything at once (next page load)
### Scenario: reject
- WHEN the admin rejects a Pending account
- THEN a reason is required; the account becomes Not approved and the user sees the reason on the dashboard
### Scenario: history
- THEN every decision is recorded with time, admin and reason, and shown on the account
## Change log
- CHG-005 2026-12-23: first version
- CHG-006 2026-12-23: ADM-005 accounts queue, ADM-006 approve / reject accounts
