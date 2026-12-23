# Admin review
Source: prd.md ADM-001 to ADM-011, BR-001, BR-005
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
- THEN the admin sees them oldest first with reference, title, owner role (Seller / Broker), city, submitted time and reason chips (AI flag, Possibly duplicate, Check could not run); filter by reason; count shown
### Scenario: review page
- WHEN the admin opens one
- THEN they see the full listing (all photos, the video, documents, location and map pin), each flagged item marked with its reason, and for "Possibly duplicate" the comparison table (ADM-007)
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
## ADM-007 Possibly duplicate (CHG-007)
### Scenario: compare
- WHEN the admin opens a listing tagged "Possibly duplicate"
- THEN they see the reason (same address as the owner's own listing, or as another user's listing) and, for each matching listing, a full comparison: both references, both owners, every value side by side with differences highlighted
### Scenario: not a duplicate
- WHEN the admin chooses "Not a duplicate"
- THEN the tag is removed, the decision is recorded in the history (ADM-004), and the two listings are never flagged against each other again; the listing stays In review until the admin approves or rejects it [ASSUMPTION]
- AND a matching listing that was tagged only because of this pair loses its tag too, recorded in its history
### Scenario: is a duplicate
- THEN the admin rejects with the reason "Duplicate listing" (ADM-003)
### Scenario: admin only
- WHEN a seller or broker tries to mark a listing "Not a duplicate"
- THEN it is refused
## ADM-008 Admin layout (CHG-007)
### Scenario: same look as the seller app
- THEN the admin console uses the seller app's layout: a left sidebar with the logo, "Admin", and Overview, Review queue (count), Listings, Accounts (Pending count); the admin name and Log out at the bottom; on phones a bottom bar; the same cards, badges, buttons and colours (ADR-0007)
## ADM-009 Admin overview (CHG-007)
### Scenario
- WHEN the admin logs in
- THEN they see "Welcome, admin", count cards (In review, Possibly duplicate, Accounts pending, Active listings, All listings, All users), the 5 oldest listings waiting for review and the 5 oldest pending accounts, each with a link
## ADM-010 All listings (CHG-007)
### Scenario: list
- THEN the admin sees every listing of every user and status, newest first, 20 per page, with photo, reference, title, owner name and role, city and locality, price, status and tags (Possibly duplicate, AI flag)
### Scenario: search and filter
- THEN they can search by reference, title or owner name and filter by status, city and tag
### Scenario: open
- THEN the listing opens read only with all media, documents, location and its review history; drafts included [ASSUMPTION]
## ADM-011 All users (CHG-007)
### Scenario: list
- THEN Accounts also has an "All" list with search by name, email or mobile, showing each user's role, status and number of listings
### Scenario: open a user
- THEN the admin sees the user's details, approval history and all their listings, with approve or reject as in ADM-006
## Change log
- CHG-005 2026-12-23: first version
- CHG-006 2026-12-23: ADM-005 accounts queue, ADM-006 approve / reject accounts
- CHG-008 2026-12-23: ADM-007 no photo-match reason (photos are not compared across users)
- CHG-007 2026-12-23: ADM-007 possibly duplicate, ADM-008 sidebar layout, ADM-009 overview, ADM-010 all listings, ADM-011 all users
