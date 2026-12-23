# Listings — create and edit
Source: prd.md LST-001 to LST-021, BR-002, BR-003
Related ADRs: ADR-0006 (normalised data), ADR-0002 (sharp for images), ADR-0008 (photo checks, address to pin), ADR-0009 (video, AI check, review)
## LST-001/002 Wizard and drafts
### Scenario: save a draft early
- WHEN a user fills only the title and type and clicks "Save as draft"
- THEN a Draft listing exists with a reference
### Scenario: moving between steps
- WHEN the user goes from Pricing back to Location and forward again
- THEN everything typed is still there
## LST-003 Basic information
### Scenario: purpose limited by type
- WHEN the type is Plot
- THEN the purposes offered are those the master data allows for plots (Sale, Lease)
## LST-004 Location
### Scenario: cascading choices
- WHEN the user picks state Rajasthan
- THEN only Rajasthan's cities are offered; picking Jaipur offers Jaipur's localities
### Scenario: bad PIN
- WHEN the PIN is not 6 digits starting 1–9
- THEN it is refused on the field
### Scenario: map pin outside India
- THEN it is refused
## LST-005 Fields by type (from master data)
### Scenario: plot
- WHEN the type is Plot
- THEN bedrooms, bathrooms, balconies, floor, furnishing and carpet area are not shown or required; plot area is required
### Scenario: office
- WHEN the type is Office space
- THEN bedrooms and balconies are not shown; carpet area, floor and total floors are shown
### Scenario: server ignores fields that do not apply
- WHEN the API receives bedrooms for a plot
- THEN they are not stored
## LST-006 Area and floor sanity
### Scenario: carpet above built-up
- THEN it is refused with a message on carpet area
### Scenario: floor 8 of 5
- THEN it is refused
## LST-007 Pricing by purpose
### Scenario: rent
- WHEN purpose is Rent
- THEN monthly rent and security deposit are asked, not an expected sale price
### Scenario: sale price per unit
- WHEN the price is ₹45,00,000 and built-up area 1,500 sq ft
- THEN "₹3,000 per sq ft" is shown
### Scenario: lease
- THEN lease rent, deposit, lease period and lock-in (months) are asked; lock-in may not exceed lease period
## LST-008 Amenities from the database
### Scenario: commercial
- WHEN the category is Commercial
- THEN only amenities that apply to commercial are offered
## LST-009 Images
### Scenario: upload with GPS data
- WHEN a JPEG with GPS EXIF is uploaded
- THEN a WebP without metadata and a thumbnail are stored
### Scenario: cover and order
- WHEN the user makes the third image the cover and moves it first
- THEN that image is the only cover and listed first
### Scenario: limits
- WHEN a 12 MB image, a GIF, or a 31st image is uploaded
- THEN it is refused with the reason
## LST-010 Documents
### Scenario: private
- WHEN another logged-in user requests the document
- THEN the answer is not found
## LST-011 Additional information optional
### Scenario
- THEN a listing can be published with all additional-information fields empty
## LST-012 Broker listings carry owner details
### Scenario: missing authorisation
- WHEN a broker publishes without owner name, owner mobile or the authorisation tick
- THEN publishing is refused
### Scenario: seller listing
- THEN no owner details are asked; the listing shows "Owner"
## LST-013 Review and publish
### Scenario: complete and nothing flagged
- WHEN all required fields for the type and purpose are valid, there are 3+ images, no photo or video is flagged (LST-020) and no other listing has the same address (LST-021)
- THEN the listing becomes Active immediately
### Scenario: complete but flagged (CHG-005)
- WHEN the listing is complete but a photo or the video is flagged, or it is a possible duplicate (LST-021, LST-022)
- THEN the user sees every reason; on "Submit for review" the listing becomes In review (not live) with those reasons; "Cancel" leaves it as it was
### Scenario: checks still running
- WHEN a photo or the video is still being checked
- THEN publishing is refused with "Photo and video checks are still running. Try again in a minute."
### Scenario: incomplete
- THEN publishing lists every missing item and the step it is on
## LST-014 Reference
### Scenario
- THEN each listing gets a unique "PR-" + 6 digits that never changes
## LST-015 Same rules on server and form
### Scenario: bypassing the form
- WHEN invalid data is sent straight to the API
- THEN it is refused with field errors
## LST-016 Duplicate photos (same user only)
### Scenario: same photo again on another of my listings
- WHEN a user uploads a photo that is the same as a photo on any of their own listings (any status), even if resized, re-saved or in another format
- THEN it is refused with "You have already used this photo on listing PR-100123" and nothing is stored
### Scenario: same photo twice on the same listing
- WHEN the user uploads a photo that is already on this listing
- THEN it is refused with "This photo is already on this listing"
### Scenario: several files at once
- WHEN the user picks two copies of the same photo in one go
- THEN the first is uploaded and the second is refused; the other photos are uploaded as usual
### Scenario: different users
- WHEN broker B uploads a photo that is the same as one on owner A's listing
- THEN it is accepted (brokers may list the same property)
### Scenario: deleted
- WHEN the user deleted the photo or its listing earlier
- THEN the same photo can be uploaded again
### Scenario: different photos of the same room
- WHEN two different shots of the same room are uploaded
- THEN both are accepted
## LST-017 Blurry photos
### Scenario: blurry
- WHEN a photo's sharpness is below the configured minimum
- THEN it is refused with "This photo is too blurry. Please upload a sharper one." and nothing is stored
### Scenario: sharp
- WHEN a normal, in-focus photo is uploaded
- THEN it is accepted
## LST-018 Map pin placed from the address
### Scenario: first pin from the address
- WHEN the listing has no pin yet, the city and locality are chosen, and the user finishes typing the address or PIN code (leaves the field)
- THEN the address is looked up and the pin is placed at the result, with the message "Pin placed from your address. Drag it to the exact spot."
### Scenario: address not found
- WHEN the full address is not found
- THEN the pin is placed at the locality (locality and city); if that is not found either, the map centres on the city and the user drops the pin
### Scenario: result too far away
- WHEN the result is more than 50 km from the chosen city's centre
- THEN it is ignored and the next fallback is used
### Scenario: user already placed the pin
- WHEN the user has clicked or dragged the pin, or the listing was saved with a pin
- THEN later address changes do not move it; a "Place pin from address" button moves it on request
### Scenario: lookup service down
- WHEN the lookup fails or takes more than 5 seconds
- THEN no error blocks the form; the user drops the pin by hand as before
## LST-019 Property video (optional)
### Scenario: upload
- WHEN the user uploads one MP4, MOV or WebM video of up to 2 minutes and 100 MB on the Images step
- THEN it shows "Processing…", then plays in the page with a poster frame; it is stored as a 720p MP4 without location data
### Scenario: limits
- WHEN the video is longer than 2 minutes, larger than 100 MB, not a video, or a second video is added
- THEN it is refused with the reason (a second video: "Remove the current video first")
### Scenario: remove and replace
- WHEN the user removes the video
- THEN it is deleted and another can be uploaded; a video is never needed to publish
### Scenario: private
- WHEN another logged-in user requests the video
- THEN the answer is not found
## LST-020 AI check on photos and video
### Scenario: checked after upload
- WHEN a photo or the video is uploaded
- THEN it shows "Checking…" and, within about a minute, either nothing (clear) or a "Possibly AI-generated" flag with the reason
### Scenario: labelled by an AI tool
- WHEN the file says it was made or edited by AI (C2PA or IPTC "trainedAlgorithmicMedia" / "compositeWithTrainedAlgorithmicMedia", or an AI tool's prompt text)
- THEN it is flagged with "This file is labelled as AI-generated" (or "…as edited with AI")
### Scenario: Gemini thinks it is AI-made
- WHEN Gemini judges a photo or the video as AI-generated or AI-edited
- THEN it is flagged with "Looks AI-generated" and Gemini's short reason
### Scenario: check could not run
- WHEN Gemini is not set up, fails or times out after retries
- THEN the item is marked "AI check could not run" and counts as flagged (the admin decides)
### Scenario: seller replaces it
- WHEN the seller deletes a flagged photo or video before publishing
- THEN the flag goes with it
### Scenario: flagged media on a live listing
- WHEN a photo or video added to an Active listing is flagged
- THEN the listing moves to In review with that reason and is not live until approved
## LST-021 Same address as another user's listing (changed by CHG-007)
### Scenario: match
- WHEN the user publishes and another user's listing that is not a draft is in the same locality with the same address after ignoring case, spaces and punctuation
- THEN the user sees "Possibly duplicate: another listing has this address" with a Compare button (LST-024); on "Submit for review" the listing becomes In review tagged "Possibly duplicate"
### Scenario: different flat in the same building
- WHEN the address differs (e.g. "B-12" and "B-14 Amrapali Marg")
- THEN it is not a match
### Scenario: re-publish of the same listing
- THEN a listing is never compared with itself
### Scenario: pair cleared by the admin
- WHEN the admin marked these two listings "Not a duplicate" (ADM-007)
- THEN they are not flagged against each other again
## LST-022 Own listing at the same address (CHG-007)
### Scenario: blocked
- GIVEN Praveen has PR-100123 Active at "B-12 Amrapali Marg", Vaishali Nagar
- WHEN he publishes another listing with the same locality and address (same matching as LST-021)
- THEN it is not published; he sees "You already have a listing at this address: PR-100123" with Compare and Cancel
### Scenario: compare and continue
- WHEN he opens Compare (LST-024), ticks "I have checked. Submit it as a possible duplicate" and chooses "Submit for review"
- THEN the listing becomes In review tagged "Possibly duplicate" (reason "Same address as your listing PR-100123") and is not live until the admin decides
### Scenario: no tick
- THEN "Submit for review" stays disabled until the tick is set
### Scenario: which of his listings count
- THEN his listings that are Active, Inactive, In review or Changes needed count; Draft, Sold and Rented do not [ASSUMPTION]
## LST-023 Same photos (changed by CHG-008)
### Scenario: same user
- WHEN Praveen uploads a photo he already used on another of his listings, at any address
- THEN it is refused at upload as in LST-016 ("You have already used this photo on listing PR-100123"); nothing is flagged because the photo never reaches the second listing
### Scenario: different users
- WHEN broker B's listing has a photo that is the same as one on Praveen's listing
- THEN it is not compared and not flagged (brokers may list the same property, LST-016)
## LST-024 Compare a possible duplicate (CHG-007)
### Scenario: table
- WHEN the user chooses Compare
- THEN a table shows "This listing" and "Other listing" side by side, one row each for address, locality and the details in A14; rows that differ are highlighted
### Scenario: other listing is the user's own
- THEN it shows the other listing's reference and its values
### Scenario: other listing belongs to someone else
- THEN each row shows only "Same" or "Different"; never the other listing's owner, reference, values or photos (D7)
### Scenario: more than one match
- THEN one table per matching listing, newest first, up to 5 [ASSUMPTION]
### Scenario: later
- WHEN the listing is In review or Changes needed with the "Possibly duplicate" tag
- THEN the owner sees the tag on the listing and can open Compare from it
### Scenario: only the admin clears it
- THEN the owner cannot remove the tag or mark the listing "Not a duplicate"
## Change log
- CHG-001 2026-12-22: v1 sale listing (removed)
- CHG-002 2026-12-23: rewritten for Phase 1 (sale/rent/lease, all categories, wizard)
- CHG-003 2026-12-23: LST-016 duplicate photos (same user), LST-017 blurry photos, LST-018 pin from address
- CHG-005 2026-12-23: LST-013 flagged listings go to review; LST-019 video, LST-020 AI check, LST-021 same address
- CHG-007 2026-12-23: LST-021 other users only, LST-022 own listing at same address, LST-023 same photos, LST-024 compare
- CHG-008 2026-12-23: LST-023 photos are compared only within the same user's listings (refused at upload, LST-016); other users' photos are never flagged
