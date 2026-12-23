# Listing management
Source: prd.md MNG-001 to MNG-006, BR-004, BR-005
Related ADRs: ADR-0009
## MNG-001/002 List, search, filter
### Scenario: filters
- GIVEN a user's listings of several types, purposes and statuses
- WHEN they filter Purpose = Rent and Status = Active and search "vaishali"
- THEN only their active rent listings matching "vaishali" in title, reference or locality show, 12 per page
## MNG-003 Actions
### Scenario: deactivate and activate
- WHEN the user deactivates an Active listing
- THEN it becomes Inactive; activating it runs the publish checks again, including LST-020 and LST-021 (flagged → In review)
### Scenario: in review (CHG-005)
- WHEN a listing is In review
- THEN the user can view, edit and delete it, but cannot activate, deactivate or mark it Sold / Rented
### Scenario: mark sold / rented
- THEN a sale listing can be marked Sold; a rent or lease listing Rented
### Scenario: delete
- WHEN the user confirms delete
- THEN the listing, its images and documents are removed
## MNG-004 Editing an active listing
### Scenario: edit breaks a rule
- WHEN an edit to an Active listing removes the price
- THEN the save is refused and the listing stays as it was
### Scenario: edit changes the address to another listing's address (CHG-005)
- WHEN a saved edit of an Active listing makes its address match another listing (LST-021)
- THEN the user is shown the comparison first; confirming moves the listing to In review
## MNG-006 Review status and reason
### Scenario: in review
- WHEN a listing is In review
- THEN its card, detail page and dashboard show "In review" and every reason (e.g. "Photo 3: possibly AI-generated", "Another listing has this address")
### Scenario: changes needed
- WHEN the admin rejects it with a reason
- THEN it shows "Changes needed" with the admin's reason; after editing, "Submit again" runs the checks and sends it back to In review
### Scenario: approved
- WHEN the admin approves it
- THEN it becomes Active and the review reasons are no longer shown
## MNG-005 Only your own
### Scenario: another user's listing id
- WHEN user B opens, edits, deletes or uploads to user A's listing
- THEN the API answers 404 and nothing changes
## Change log
- CHG-002 2026-12-23: first version
- CHG-005 2026-12-23: In review / Changes needed statuses, MNG-006
