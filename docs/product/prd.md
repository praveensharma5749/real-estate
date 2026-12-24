# PRD: Real estate listing platform — Phase 1 (seller and broker web)
Source: the "Phase 1 Development" brief of 2026-12-23; draft R1 specs in docs/reference/specs-r1/
(m0, r1, r2, s01 used for fields and rules); user decisions of 2026-12-23 (see Decisions).
Replaces the v1 PRD (WhatsApp slice, CHG-001), whose code is removed (CHG-002).

## Roles
- **Seller** — an individual property owner who lists their own property.
- **Broker** — a real estate agent who lists properties on behalf of owners; has business details.
- **Visitor** — anyone on the public landing page.
- **Admin** — reviews flagged listings and approves or rejects them (CHG-005). No other admin powers in Phase 1.
- **Chat user** — anyone who writes to our WhatsApp number (CHG-009). Not a web account; may be an owner, broker, builder, tenant or buyer.
No buyer role in Phase 1.

## Landing page   (prefix LND)
- LND-001 A visitor SHALL see a public landing page with: navigation bar with logo, hero with headline and real estate imagery, what the platform does, platform highlights, benefits for sellers, benefits for brokers, how it works (steps), calls to action, Register and Login buttons, and a footer. Priority: Must
- LND-002 The landing page SHALL work on desktop, tablet and mobile, and SHALL NOT show any property listings or search (no buyer side in Phase 1). Priority: Must
- LND-003 Platform highlight numbers on the landing page SHALL NOT be invented; they show only facts (e.g. supported cities, property types) read from master data. Priority: Must

## Accounts and authentication   (prefix AUTH)
- AUTH-001 A visitor SHALL register as **Seller** or **Broker** with: full name, email, mobile number (Indian 10-digit), password, confirm password, acceptance of terms and privacy notice, and confirmation of being 18 or older. Priority: Must
- AUTH-002 A broker SHALL also give: agency/company name, business address, city, business phone; optional business email and optional RERA agent registration number. Priority: Must
- AUTH-003 Email and mobile number SHALL each be unique across accounts; the password SHALL be at least 8 characters with a letter and a number; passwords are stored only as a salted slow hash. Priority: Must
- AUTH-004 WHEN registration succeeds THE SYSTEM SHALL log the user in, open their dashboard and put the account in the admin's queue as Pending; the admin approves or rejects it with a reason (Not approved). Priority: Must (changed by CHG-006; was: no approval step)
- AUTH-011 WHILE an account is Pending or Not approved THE SYSTEM SHALL let the user log in and see their dashboard and listings, but SHALL disable and refuse every change (listings, status, uploads) and show the account message. Priority: Must (CHG-006)
- AUTH-005 A user SHALL log in with email **or** mobile number plus password. Wrong credentials give one generic message (no hint which part was wrong). Priority: Must
- AUTH-006 After 10 failed logins for one account or IP in 15 minutes, further attempts SHALL be refused for 15 minutes. Priority: Must
- AUTH-007 A user SHALL request a password reset by email; the email holds a single-use link valid 30 minutes. The response is the same whether or not the email exists. Priority: Must
- AUTH-008 WHEN a password is reset or changed THE SYSTEM SHALL end all other sessions of that user. Priority: Must
- AUTH-009 Sessions SHALL use an http-only cookie; a session lasts 7 days, or 30 days with "Keep me signed in". Logout ends the session. Priority: Must
- AUTH-010 All dashboard pages and APIs SHALL require login; logged-out visitors are sent to login and returned to the page they wanted. Priority: Must

## Profile   (prefix PRF)
- PRF-001 A user SHALL view and edit their name and mobile number; brokers also edit their business details. Priority: Must
- PRF-002 A user SHALL change their email only after entering their current password. Priority: Must
- PRF-003 A user SHALL change their password by entering the current one. Priority: Must
- PRF-004 A user SHALL delete their account after typing their password; their listings, images and documents are deleted with it. Priority: Should

## Dashboard   (prefix DSH)
- DSH-001 After login a user SHALL see a dashboard with a welcome, counts of total, active, draft and inactive listings, their most recently added listings, and a quick "Add property" action. Priority: Must
- DSH-002 All dashboard numbers and records SHALL come from the database for that user only. Priority: Must

## Listings — create and edit   (prefix LST)
- LST-001 A user SHALL create a listing in a 7-step wizard: Basic information, Location, Property details, Pricing, Amenities, Images and documents, Review and publish; with a progress indicator. Priority: Must
- LST-002 Moving between steps SHALL NOT lose entered data; "Save as draft" is available on every step and drafts can be incomplete. Priority: Must
- LST-003 Basic information: title (10–100 chars), category, property type, purpose (Sale / Rent / Lease, limited to what the type allows), description (optional, max 4000), furnishing (where it applies), availability. Priority: Must
- LST-004 Location: country, state, city, locality (all from master data), sub-locality (text), complete address, PIN code (6 digits), landmark (optional), and a map pin. Address, PIN and pin are private to the user in Phase 1. Priority: Must
- LST-005 Property details SHALL show only the fields that apply to the chosen property type, and mark which are required, from master data (e.g. a plot has no bedrooms; an office has no BHK; a flat has floor and total floors). Fields: built-up, carpet, super built-up and plot area with a unit (sq ft, sq m, sq yd, acre); bedrooms, bathrooms, balconies; floor and total floors; property age; facing; covered and open parking spaces; furnishing; construction status and possession date (if under construction); available-from date (rent/lease). Priority: Must
- LST-006 Carpet area SHALL NOT exceed built-up area, built-up SHALL NOT exceed super built-up; floor SHALL NOT exceed total floors. Priority: Must
- LST-007 Pricing depends on purpose: **Sale** — expected price, negotiable, maintenance per month (optional), price per area unit shown automatically; **Rent** — monthly rent, security deposit, maintenance per month or "included", negotiable; **Lease** — monthly lease rent, security deposit, lease period and lock-in in months, negotiable. All purposes: optional additional charges (name, amount, one-time / monthly / yearly). Money is whole rupees, shown in lakh/crore style. Priority: Must
- LST-008 Amenities SHALL be chosen from a database list grouped by kind, filtered to those that apply to the property category. Priority: Must
- LST-009 Images: upload many at once (JPEG, PNG, WebP; max 10 MB each; max 30 per listing), preview, remove, choose the cover image, reorder. Location data (EXIF/GPS) is removed; images are stored as WebP plus a thumbnail. Priority: Must
- LST-010 Documents (optional): upload PDF, JPEG or PNG (max 10 MB, max 10 per listing) with a document type from master data; documents are private and only their owner can open them. Priority: Must
- LST-011 Additional information (optional): ownership type, documentation status, RERA registration number, property identification number (e.g. municipal ID / khasra), remarks. Priority: Must
- LST-012 A broker's listing SHALL also record the property owner's name and mobile, and a confirmation that the owner authorised the listing. Every listing shows whether it is listed by Seller (owner) or Broker. Priority: Must
- LST-013 Review and publish SHALL show a full preview. Publishing checks every required field for the type and purpose and at least 3 images; on success the listing becomes **Active** at once, unless a photo or video is flagged (LST-020) or another listing has the same address (LST-021): then it goes to **In review** for the admin (CHG-005). Priority: Must
- LST-014 Each listing SHALL get a permanent reference like `PR-100001`. Priority: Must
- LST-015 Every field SHALL be validated on the server with the same rules the form uses; errors show next to the field and on the step that has them. Priority: Must
- LST-016 A photo SHALL be refused if the same user already has the same photo (even resized or re-saved) on any of their listings. Photos on other users' listings are not compared, because brokers may list the same property. Priority: Must (CHG-003)
- LST-017 A photo SHALL be refused if it is too blurry, with a reason. Priority: Must (CHG-003)
- LST-018 When a listing has no pin yet, the map pin SHALL be placed automatically from the typed address (falling back to the locality); the user can move it. Priority: Must (CHG-003)
- LST-019 A listing MAY have one walk-through video (MP4, MOV or WebM; up to 2 minutes and 100 MB), stored as a 720p MP4 with a poster frame; private to the owner and the admin. Priority: Must (CHG-005)
- LST-020 Every photo and the video SHALL be checked for AI generation (labels in the file, and Gemini); a flagged item is shown to the user while listing, and a listing with flagged media goes to admin review instead of going live. Priority: Must (CHG-005)
- LST-021 On publish, the listing SHALL be compared with other users' non-draft listings in the same locality with the same address; a match is tagged "Possibly duplicate" and goes to admin review. Priority: Must (CHG-005, changed by CHG-007)
- LST-022 A user SHALL NOT publish a listing at the same address as one of their own live listings unless they compare the two and confirm; it then goes to admin review tagged "Possibly duplicate". Priority: Must (CHG-007)
- LST-023 Photos SHALL be compared only within the same user's listings: a repeat is refused at upload (LST-016); photos on other users' listings are never flagged. Priority: Must (CHG-007, changed by CHG-008)
- LST-024 The user and the admin SHALL be able to compare a possible duplicate with the matching listing in a side-by-side table (users see only Same / Different for other users' listings). Priority: Must (CHG-007)
- LST-025 The Property details step SHALL ask optional property questions in six groups (colony and building, security, distance to nearby places, surroundings, inside the home, parking and access); answers never block saving or publishing. Priority: Must (CHG-013)
- LST-026 The questions, groups, answer options, single or multiple choice and the categories that see each question SHALL come from master data. Priority: Must (CHG-013)
- LST-027 The server SHALL refuse answers that do not fit the question and drop answers for questions that do not apply to the property type. Priority: Must (CHG-013)
- LST-028 Answered questions SHALL be shown, by group, on the owner's property page, the review step and the admin listing page. Priority: Must (CHG-013)

## Listing management   (prefix MNG)
- MNG-001 A user SHALL see all their listings as cards or rows with cover image, title, reference, locality, price, purpose, type and status. Priority: Must
- MNG-002 A user SHALL search their listings by title, reference or locality, and filter by property type, purpose and status; with paging and sort (newest, oldest, price). Priority: Must
- MNG-003 A user SHALL view a listing's full details, edit it (opens the wizard), deactivate/activate it, mark it Sold / Rented, and delete it after confirming. Priority: Must
- MNG-004 Editing an Active listing SHALL keep it Active only if it still passes the publish checks; otherwise the save is refused with the reasons. Priority: Must
- MNG-005 A user SHALL only ever see or change their own listings, images and documents; the server checks this on every request (another user's listing answers "not found"). Priority: Must
- MNG-006 A listing In review or Changes needed SHALL show its status and every reason to its owner; after changes the owner can submit it again. Priority: Must (CHG-005)

## Admin   (prefix ADM)
- ADM-001 An admin SHALL log in at /admin/login with a username and password, separate from seller/broker accounts; there is no admin sign-up. Priority: Must (CHG-005)
- ADM-002 The admin SHALL see a queue of listings In review with their reasons, and open each with all media, documents, location and, for same-address flags, a side-by-side comparison. Priority: Must (CHG-005)
- ADM-003 The admin SHALL approve (listing becomes Active) or reject with at least one reason (listing becomes Changes needed). Priority: Must (CHG-005)
- ADM-004 Every submission and decision SHALL be recorded with time, actor, reasons and note. Priority: Must (CHG-005)
- ADM-005 The admin SHALL see new and existing accounts waiting for approval (Pending), with their details, and lists of Approved and Not approved accounts. Priority: Must (CHG-006)
- ADM-006 The admin SHALL approve an account or reject it with a reason; each decision is recorded. Priority: Must (CHG-006)
- ADM-007 Only the admin SHALL mark a possible duplicate "Not a duplicate"; the pair is not flagged again. Priority: Must (CHG-007)
- ADM-008 The admin console SHALL use the seller app's layout (left sidebar) and design. Priority: Must (CHG-007)
- ADM-009 The admin SHALL see an overview with counts and the oldest waiting items. Priority: Must (CHG-007)
- ADM-010 The admin SHALL see, search and filter all listings (read only). Priority: Must (CHG-007)
- ADM-011 The admin SHALL see and search all users and open each with their listings. Priority: Must (CHG-007)

## WhatsApp channel   (prefix WAC, CHG-009)
- WAC-001 The API SHALL answer Meta's webhook set-up check only with the right verify token. Priority: Must
- WAC-002 The API SHALL accept webhook posts only with a valid signature and only for our number. Priority: Must
- WAC-003 Every incoming message SHALL be saved and acknowledged before any work is done; saved messages survive a restart. Priority: Must
- WAC-004 A message Meta sends more than once SHALL be handled once. Priority: Must
- WAC-005 WhatsApp formats SHALL be turned into one internal format, so another channel can use the same flows. Priority: Must
- WAC-006 A chat user SHALL be recognised by Meta's user ID and/or phone number; either may be missing. Priority: Must
- WAC-007 One person's messages SHALL be handled in order; failures are retried up to 5 times, then recorded as failed. Priority: Must
- WAC-008 Outgoing messages SHALL respect WhatsApp's limits for text, buttons and lists. Priority: Must
- WAC-009 Delivery status and errors SHALL be recorded for every outgoing message. Priority: Must
- WAC-010 The bot SHALL run locally without a Meta account, keep phone numbers and message text out of logs, and delete chat data on time. Priority: Must

## Conversation engine   (prefix CNV, CHG-009)
- CNV-001 A first message SHALL get the main menu, or go straight to the choice it clearly names. Priority: Must
- CNV-002 The bot SHALL ask one question per message and save progress after every step. Priority: Must
- CNV-003 menu, help, stop, start, agent, login, my data and delete me SHALL work at every step, in English and Hindi. Priority: Must
- CNV-004 The bot SHALL get consent to a short privacy notice and an 18+ confirmation before collecting anything. Priority: Must
- CNV-005 Alerts SHALL be a separate yes/no choice that `stop` withdraws at once. Priority: Must
- CNV-006 Until chat flows exist, each choice SHALL lead to what works today, and say plainly what does not. Priority: Must
- CNV-007 A chat user SHALL be able to see and delete their chat data from the chat. Priority: Must
- CNV-008 A chat user SHALL be able to ask for a person, and SHALL NOT be told someone was reached when nobody was. Priority: Must
- CNV-009 The bot SHALL speak English and Hindi, limit floods, ignore blocked contacts and never store secret answers. Priority: Must

## Notifications   (prefix NTF, CHG-009)
- NTF-001 A notification SHALL go as a normal message inside the 24-hour window and as an approved template outside it. Priority: Must
- NTF-002 A notification SHALL be sent only to people who accepted alerts, and SHALL carry a way to stop. Priority: Must
- NTF-003 Non-urgent notifications SHALL wait during quiet hours. Priority: Must
- NTF-004 Every outgoing message SHALL be recorded with its category and expected cost. Priority: Must
- NTF-005 Template sends SHALL stay under Meta's daily limit of different people. Priority: Must
- NTF-006 The same notification SHALL NOT be sent twice. Priority: Must
- NTF-007 A person SHALL get at most one marketing notification a day. Priority: Must
- NTF-008 Template wording SHALL be kept in one place, in English and Hindi, ready to submit to Meta. Priority: Must

## Accounts made in chat   (prefix CAC, CHG-011)
- CAC-001 A person SHALL make a Seller or Broker account in WhatsApp with a confirmed mobile number and their name, without email or password; it waits for the admin like any other. Priority: Must
- CAC-002 The mobile number SHALL be confirmed with a 6-digit code sent by SMS and typed in the chat, with limits on tries and codes. Priority: Must
- CAC-003 WHERE no SMS service is set up, sign-up in chat SHALL be off in production. Priority: Must
- CAC-004 A chat SHALL be linked to an existing web account only when that account, signed in on the web, confirms it. Priority: Must
- CAC-005 `login` SHALL give a linked chat user a one-time link that opens their account on the web. Priority: Must
- CAC-006 Approval, rejection and deletion of a chat account SHALL work from the chat. Priority: Must

## Listing by chat   (prefix CLS, CHG-012)
- CLS-001 An approved owner or broker SHALL add a property for sale or rent in WhatsApp, answering only the questions its type needs, in English or Hindi. Priority: Must
- CLS-002 Every answer SHALL be saved at once, and an unfinished listing SHALL be picked up where it stopped. Priority: Must
- CLS-003 The place SHALL come from a location pin or a typed address. Priority: Must
- CLS-004 Amounts, areas and dates SHALL be understood in everyday words. Priority: Must
- CLS-005 Photos sent in chat SHALL pass the same checks as web uploads, with one answer per album. Priority: Must
- CLS-006 A preview SHALL be shown, and nothing goes live before Publish. Priority: Must
- CLS-007 A broker's chat listing SHALL be published only after the property owner agrees from their own number. Priority: Must
- CLS-008 Publishing SHALL follow the web's checks and admin review, and the outcome SHALL be told on WhatsApp. Priority: Must
- CLS-009 A live listing SHALL be changed, paused, renewed or marked sold or rented in plain words. Priority: Must
- CLS-010 `my listings` SHALL show a person's listings and let them carry on with a draft. Priority: Must

## Selling and buying by chat   (CHG-010, Proposed; not built)
Full wording and acceptance scenarios are in the specs named here. All are Priority: Must unless the spec says otherwise.
- SON-01 to SON-11 Sellers and brokers SHALL list, price, document and change a sale property in WhatsApp: docs/plan/whatsapp-sales/sales-listing-chat.md (also SLG-01, SLG-02, SLG-07, SRO-01, SRO-02).
- SBL-01 to SBL-10 Builders SHALL load projects, units, prices and offers, and change unit status by message: docs/plan/whatsapp-sales/builder-inventory-chat.md (also SLG-03).
- SBY-01 to SBY-10 Buyers SHALL search in their own words and get up to five live matches with full cost and legal status: docs/plan/whatsapp-sales/buyer-search-chat.md (SBY-06 is web only).
- SAI-01 to SAI-16 An assistant SHALL answer buyers at any hour from stored facts only, clearly labelled as AI: docs/plan/whatsapp-sales/sales-assistant.md (also SPR-01, SPR-05, STR-04, STR-06, STR-07, SLG-05, SLN-02, SLN-03).
- SLD-01 to SLD-10 Every enquiry SHALL have exactly one owner, and the buyer's number SHALL stay hidden until they share it: docs/plan/whatsapp-sales/leads.md (also SCB-05, SDB-03, SGR-01).
- SVS-01 to SVS-07 Buyers SHALL book visits by chat, with reminders and feedback: docs/plan/whatsapp-sales/site-visits.md (also SGR-04).

## Business rules
- BR-001 Listings go live without approval unless flagged (LST-020, LST-021, LST-022); flagged listings need admin approval (changed by CHG-005; was: no admin approval).
- BR-002 Master data (categories, types, which fields each type uses, purposes, amenities, statuses, units, facings, ownership types, document types, countries, states, cities, localities) lives in database tables, seeded by migrations; the web app reads it through the API, never hard-codes it.
- BR-003 Money in whole rupees; areas stored in square feet with the unit the user entered.
- BR-004 Phone numbers, addresses and exact map pins are never shown to anyone but their owner and the admin in Phase 1.
- BR-006 Account statuses: Pending, Approved, Not approved. Only Approved accounts can change listings or upload (CHG-006).
- BR-005 Listing statuses: Draft, In review, Changes needed, Active, Inactive, Sold, Rented. Deleted listings are removed.
- BR-007 WhatsApp chat data and web accounts are separate until a person links them; a matching phone number alone never links them (CHG-009).
- BR-008 WhatsApp costs are kept in rupees with four decimals (rates include fractions of a paisa); all property money stays in whole rupees (BR-003).
- BR-006 Phase 1 language: English. Money format Indian (₹42 lakh, ₹1.2 Cr, ₹14,000).

## Not in scope (Phase 1)
WhatsApp search and enquiry flows (CHG-010, not built); buyers, buyer search, public listing pages and enquiries; payments and
subscriptions; admin editing or deleting listings and users, KYC; builder inventory; legal sync; loans; ads;
AI writing aids; listing limits and freshness pings; Hindi UI.

## Decisions (user, 2026-12-23)
- D1 The v1 WhatsApp slice is deleted, not kept (it will be rebuilt on this database in a later phase).
- D2 Password reset by email (locally a test mailbox; a sending service is needed before launch).
- D3 Seed major Indian cities with their well-known localities, not Jaipur only.
- D4 Product name is "Real Estate IQ" (user, 2026-12-23).
- D5 Only flagged listings (AI-suspected media, same address) wait for admin approval; clean ones go live at once (CHG-005).
- D6 Admin login `admin`, password `12345678` for local development (user); must be changed before launch.
- D7 Same-address check covers all users' listings; users see only the names of differing details for other users' listings.
- D8 AI check = labels in the file + Gemini; one video per listing, up to 2 minutes and 100 MB.
- D10 (CHG-007) Duplicates: own same-address listing is blocked until the user compares and confirms; same photos are only checked within one user's listings (refused at upload, CHG-008); both go to the admin as "Possibly duplicate"; only the admin can mark "Not a duplicate"; user and admin can compare. The admin console gets a left sidebar like the seller app, an overview, all listings and all users.
- D9 (CHG-006) Every new seller and broker account needs admin approval; existing accounts too. Waiting accounts can log in but everything is disabled with a message; rejected accounts see "Your account is not approved".

- D11 (CHG-011) People who join by chat need no email or password: they confirm a mobile number with an SMS code typed in the chat, and wait for admin approval.
- D12 (CHG-012) Next to build: listing by chat for owners and brokers, sale and rent together; builders later.
- D13 A search with few matches shows a "See nearby areas" button; other areas are shown only when it is tapped (ADR-0001, option 3).

## Assumptions / Open questions
- A1 [ASSUMPTION] Locality lists for each seeded city are starter lists (about 15–25 well-known localities per city), to be checked and extended.
- A2 [ASSUMPTION] Email and mobile are not verified by a code in Phase 1 (the brief forbids activation steps); they are checked for format and uniqueness only.
- A3 [ASSUMPTION] Minimum 3 images to publish (kept from v1); the R1 drafts give no number.
- A4 [ASSUMPTION] Commercial and land categories are in Phase 1 (the brief asks for offices and plots; the R1 drafts had left commercial for Release 2).
- A5 [ASSUMPTION] Map tiles from OpenStreetMap while developing; replace before launch (ADR-0003 note kept in ADR-0004).
- A6 [ASSUMPTION] Landing page photos are royalty-free stock photos stored in the app, with credits.
- A7 (resolved, see D4) Product name.
- A8 [ASSUMPTION] The map opens on approximate city centres stored with the city master data (migration 20261223000003).
- A9 [ASSUMPTION] Duplicate threshold `PHOTO_DUP_MAX_DIST` = 10 of 64 fingerprint bits (measured: copies differ by up to 9, different photos by 25 or more); blur threshold `PHOTO_BLUR_MIN` = 2.5 (measured: sharp photos incl. dark and low-contrast 10–38, slightly soft 3–5, blurred 0.2–1.8). Measured on 6 sample photos; both are settings and should be rechecked with real uploads.
- A10 [ASSUMPTION] Photos uploaded before CHG-003 have no fingerprint and are not compared (only test data exists).
- A11 [ASSUMPTION] Address lookup uses the public OpenStreetMap Nominatim server while developing and our own Nominatim before launch (technical design). Indian addresses in OpenStreetMap are often incomplete, so the pin is often at the locality and the user adjusts it.
- A12 [ASSUMPTION] Photos on the user's listings of any status (including Sold, Rented, Inactive and Draft) block re-use; only deleted photos and listings free them (draft default, approved with CHG-003).
- A13 [ASSUMPTION] "Same address" = same locality and the same complete address text after ignoring case, spaces and punctuation; typos and different wording are not caught. Drafts are not compared.
- A14 [ASSUMPTION] Details compared for LST-021: purpose, property type, price or rent, deposit, the four areas, bedrooms, bathrooms, balconies, floor, total floors, furnishing, facing, construction status, sub-locality, PIN, title.
- A15 [ASSUMPTION] Gemini is asked once per photo and once per video (8 still frames from it); reasons are kept short; settings `GEMINI_API_KEY`, `GEMINI_MODEL`. Without a key every item is "AI check could not run" and flagged.
- A16 [ASSUMPTION] The seller is told about review results in the app only (no email).
- A17 [ASSUMPTION] A listing In review can be edited by its owner; editing does not take it out of the queue; the admin sees the latest version.
- A18 [ASSUMPTION] Gemini is checked once per uploaded file; a flag stays until the file is deleted (approval does not clear the file's flag, but approved listings do not return to review for the same file).
- A19 Gemini free tier for now (user, 2026-12-23); Google may use the media; paid tier or another provider before launch (ADR-0009).
- A20 [ASSUMPTION] Photos uploaded before CHG-005 count as checked (only test data exists).
- A21 [ASSUMPTION] A Pending or Not approved user can still use Account to change their password and log out.
- A22 [ASSUMPTION] Listings that already exist keep their status when their owner becomes Pending; the owner just cannot change them until approved. The admin's listing review is unaffected.
- A23 [ASSUMPTION] A Not approved account can be approved later by the admin (e.g. after the user calls); the user cannot re-apply from the app.
- A24 [ASSUMPTION] No email or SMS on approval or rejection; the user sees it on the dashboard.
- A25 [ASSUMPTION] Rejecting needs a reason (free text); approving does not.
- A26 [ASSUMPTION] (CHG-007) "Own live listing" for LST-022 = Active, Inactive, In review or Changes needed; Draft, Sold and Rented do not block.
- A27 (removed by CHG-008) Photo matches across users are no longer flagged.
- A28 [ASSUMPTION] (CHG-007) "Not a duplicate" only removes the tag; the admin still approves or rejects the listing.
- A29 [ASSUMPTION] (CHG-007) Up to 5 matching listings are compared, newest first.
- A30 [ASSUMPTION] (CHG-007) The admin's All listings includes drafts; everything there is read only.
- A31 [ASSUMPTION] (CHG-013) The property questions are asked for residential types only; they are written for homes. Commercial and land can be added later as data.
- A32 [ASSUMPTION] (CHG-013) Answer options for questions where the request gave none (road type, lift, the yes/no surroundings questions, balcony facing incl. "No balcony", leakage, utility area, ambulance and wheelchair access) are as listed in specs/listings/spec.md.
- A33 [ASSUMPTION] (CHG-013) CCTV cameras and drinking water allow more than one answer; all other questions take one.
- A34 [ASSUMPTION] (CHG-013) The answers are not part of the duplicate compare table (A14 unchanged).
- A35 [ASSUMPTION] (CHG-013) Listing by chat (CLS-*) does not ask these questions; the owner can answer them later on the web.
- B1 [ASSUMPTION] Raw WhatsApp events are kept 7 days for fault finding (CHG-009); the technical design gives no period.
- B2 [ASSUMPTION] Flood limit: 30 messages or 60 photos a minute per person (CHG-009, CHG-012).
- B3 [ASSUMPTION] Quiet hours are 9 pm to 8 am India time (CHG-009); the technical design says only "at night".
- B6 [NEEDS CLARIFICATION] The chat privacy notice is a plain-language draft; it needs a legal check, and the web app has no privacy page to link to yet (CHG-009).
- B4 [ASSUMPTION] The Hindi bot and template wording is a first draft and needs a native review before launch (CHG-009).
- B5 [ASSUMPTION] The free 1,000 service messages are counted per calendar month in India time (CHG-009); Meta's bill is the final word.
- B8 [ASSUMPTION] After a seller steps into a chat, the assistant stays silent until handed back or 12 hours without a seller reply (CHG-010).
- B9 [ASSUMPTION] A builder's selling points need admin approval before the assistant uses them (CHG-010).
- B10 [ASSUMPTION] No morning summary is sent when there is nothing new (CHG-010).
