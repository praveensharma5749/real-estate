# CHG-010: Specs for selling and buying by chat
## Request
Status: Proposed (2026-12-23). The user supplied the sales requirements (Model 2) on 2026-12-23. **Specs only; no code.**
Turns the sales requirements that run in WhatsApp into six specs. Requirement IDs are the source document's own (SON-01 style), so they can be
traced; they do not clash with this repository's IDs.
The files are in docs/plan/whatsapp-sales/, not in specs/, because specs/ holds what each part does now and `pnpm test:coverage` expects a test for every ID there.
Each moves to specs/ in the change that builds it.
## Spec changes   IDs added
| Spec | IDs |
|---|---|
| docs/plan/whatsapp-sales/sales-listing-chat.md | SON-01–11, SLG-01, SLG-02, SLG-07, SRO-01, SRO-02 |
| docs/plan/whatsapp-sales/builder-inventory-chat.md | SBL-01–10, SLG-03 |
| docs/plan/whatsapp-sales/buyer-search-chat.md | SBY-01–05, SBY-07–10 |
| docs/plan/whatsapp-sales/sales-assistant.md | SAI-01–16, SPR-01, SPR-05, STR-04, STR-06, STR-07, SLG-05, SLN-02, SLN-03 |
| docs/plan/whatsapp-sales/leads.md | SLD-01–10, SCB-05, SDB-03, SGR-01 |
| docs/plan/whatsapp-sales/site-visits.md | SVS-01–07, SGR-04 |

The chatbot brief's list leaves out these, though they also happen in chat, so they are included: SLG-02, SLG-03, SLG-05, SLG-07, SRO-01, SRO-02,
SLN-02, SLN-03, SPR-05, STR-04, STR-06.

**Not here, first release, mostly web or admin:** SBY-06, STR-01, STR-02, STR-03, STR-05, STR-08, STR-09, STR-10, SDB-01, SDB-02, SDB-04, SDB-05, SDB-06, SDB-07,
STK-01, STK-02, STK-03, STK-04, STK-05, STK-06, SPR-02, SPR-03, SLG-04, SLN-01, SRO-03, SRO-04, SRO-05, SCB-01, SCB-02, SCB-03, SGR-02, SGR-03,
SAT-01, SAT-02, SAT-03, SAT-04, SAT-05. (STR-10 is built: CNV-004, CNV-007.) **Later release:** SPR-04, SLG-06, SLN-04, SCB-04, SGR-05, SNR-01, SNR-02, SNR-03.
**General rules used throughout:** SNF-01 to SNF-10.
## Where the documents disagree, and what the specs say
Order used: chatbot brief, technical design, then the requirements document.
| Point | Requirements document | These specs | Why |
|---|---|---|---|
| Other channels (SBY-01, SBY-09, SVS-02) | Telegram, email | WhatsApp and push only | brief |
| Same property from several brokers (SON-10) | One merged listing | All copies, lowest total cost first | brief, LST-09 |
| Duplicates (SLG-02) and LST-09 | Hide until resolved / show all | Rival sellers: to the admin. Owner-confirmed brokers: shown together | the two rules cover different cases |
| Seller identity (SLG-01) | DigiLocker or e-KYC | UIDAI offline verification | brief |
| Duty and registration rates (SAI-06) | Table kept by the admin | Read from the state portal, kept with source and date | design |
| Results on WhatsApp (SBY-04) | All five details on each result | List of names and prices, then a full card for the one chosen | a WhatsApp list row holds 24 + 72 characters |
| Seller's price range (SON-08) | The AI never reveals it | It is also never sent to the AI | what the AI does not have, it cannot leak |
## Decisions needed
Answered by the user on 2026-12-23: **Q6** owner and broker listing first (PRD D12); **Q7** a "See nearby areas" button (PRD D13).
- [NEEDS CLARIFICATION] **Q6 Build order.** The brief starts with owner listing; the requirements document's risk section says builder projects, assistant and lead inbox
  first, owner resale and plots next. This repository has seller and broker accounts and listings, but nothing for builders yet.
- [NEEDS CLARIFICATION] **Q7 Fewer than three matches** (SBY-05, TEN-07): suggest other areas, or stay strict (ADR-0001)? Same as CHG-009 Q4. Suggested: ADR-0001's own option 3,
  a "See nearby areas" button.
- [NEEDS CLARIFICATION] **Q8 One lead per seller** (SLD-08) or per listing (design's data model)? The spec follows SLD-08's acceptance check.
- [NEEDS CLARIFICATION] **Q9 Buyer code in chat** (SCB-05): is a "Confirm my number" button enough?
- [NEEDS CLARIFICATION] **Q10 "Token received"** (SON-11): keep the listing visible with a label, or hide it?
## What the database lacks today
- **Plots and houses:** dimensions, road width, corner, approving authority, patta status, land-use conversion, boundary wall, loan eligibility, gated; **builder floors:** independent
  entry, roof rights, land share. Documents: patta, conversion order.
- **Costs:** `listing_charges` has free-text names; SON-04 and SAI-06 need known kinds (parking, club, PLC, maintenance deposit, GST, transfer).
- **Everything for builders:** a builder role, organisations and teams, projects, units, price lists, offers.
- **Everything for buyers:** saved searches, approved facts, leads, visit slots and visits, introduction log, promise record.
- A "token received" state, and a lead on `wa_messages` so cost per lead (SNF-01) can be counted.
- BR-004 (exact pin never shown) must allow the buyer of a booked visit (SVS-01).
## Suggested order, each its own change
1. Accounts for chat users (CHG-009 Q1, Q2) with an ADR.
2. Listing by chat for owners and brokers, rent and sale together (OWN, SON): the steps are shared and the tables mostly exist.
3. Buyer and tenant search (SBY, TEN).
4. Leads and visits (SLD, SVS), then the assistant (SAI), which needs approved facts and leads.
5. Builder accounts, projects and inventory (SBL, BLD) with an ADR.
## Tasks
- [ ] User approves the specs and answers the decisions above
## Proof
Every requirement ID in the sales part of the source document is listed in this record (checked by script). No code changed.
