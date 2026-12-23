# CHG-005: Property video, duplicate-address check, AI check on photos and video, admin review
Status: Done (2026-12-23). Approved by user 2026-12-23; Gemini free tier for now
Replaces the unapproved draft CHG-004 (AI-labelled photos are now flagged for review, not refused).

## Request
User, 2026-12-23:
0. Add a property video option.
1. On Publish, check in the background for another listing at the same address and show the user which details differ.
2. An admin dashboard (login `admin`, password `12345678`) where the admin reviews listings sent for approval and flagged listings.
3. Check every photo and video for AI generation; tell the seller while they list; such a listing is not live until the admin
   approves it. Until then the seller sees it as "In review", and a rejection comes with a reason (e.g. "images are not correct", "AI generated").

User answers (2026-12-23):
- Only **flagged** listings wait for approval; clean listings still go live at once.
- Duplicates are checked against **all users'** listings; the user sees the **names** of the details that differ, not the other person's values (BR-004). The admin sees both.
- AI check: **labels in the file + Gemini review** (Gemini can be wrong, so it only flags for the admin).
- Video: **1 per listing, up to 2 minutes and 100 MB**, MP4 / MOV / WebM, optional.

## Product rules that change
- BR-001 "No admin approval anywhere in Phase 1" → flagged listings need admin approval (BR-001 rewritten).
- BR-005 statuses gain **In review** and **Changes needed** (rejected by the admin, with a reason).
- LST-013 Publish → Active only when nothing is flagged; otherwise → In review.
- New role **Admin**; admin panel moves from "Not in scope" to in scope (review only: no user management, no editing listings).

## Spec changes
- `specs/listings/spec.md`: LST-013 changed; added LST-019 video, LST-020 AI check, LST-021 duplicate address on publish.
- `specs/listing-management/spec.md`: MNG-003 and MNG-004 changed for the new statuses; MNG-006 review status and reason shown to the owner.
- `specs/dashboard/spec.md`: DSH-001 counts include In review and Changes needed.
- New `specs/admin/spec.md`: ADM-001 admin login, ADM-002 review queue, ADM-003 approve / reject with reason, ADM-004 review history.
- `docs/product/prd.md`: roles, LST-013, LST-019–021, MNG-006, ADM-001–004, BR-001, BR-005, scope, decisions D5–D8, assumptions A13–A19.

## Needs an ADR first
Yes. See `docs/architecture/adr/0009-admin-review-video-ai-check.md` (Proposed): separate admin accounts and sessions;
ffmpeg (bundled `ffmpeg-static`/`ffprobe-static` npm packages, so nothing to install) for video; Gemini API for the AI check, which
sends photos and video to Google; checks running in the background inside the API.

## Out of scope
Admin editing or deleting listings; admin managing users or other admins; notifications to the seller by email/SMS about the
review (they see it in the app); several videos; 360° tours; AI checks on documents; public listing pages.

## Tasks
- [x] Approval of this change and ADR-0009 (Gemini API key still to be added by the user in `apps/api/.env`; without it every item is "AI check could not run" and goes to the admin)
- [x] Failing tests first: LST-013, LST-019–021, MNG-003/004/006, DSH-001, ADM-001–004 (apps/api/test/review.test.ts, 28 tests)
- [x] Migration 20261223000006_review_video_admin.sql (statuses, admins, admin_sessions, listing_videos, ai_status/ai_reason, listing_reviews); applied locally
- [x] API: video upload/convert (bundled ffmpeg), AI check (labels + Gemini, background queue), same-address check on publish/activate/edit, admin routes
- [x] Web: video and AI flags in Images step, review dialog on publish/activate/edit, In review / Changes needed badges, reasons, filters, dashboard counts, "Submit again"; admin login, queue, review page with approve / send back
- [x] Docs: README, data-model.md, .env.example names
- [x] Reviewer pass. Fixed: a file labelled as AI on a live listing now goes to review at once (not after the queue); A18 (an approved file does not send the listing back on re-activation); other admin accounts are switched off when ADMIN_USERNAME changes; 9 more tests
- [x] Browser check (Playwright): Images step flags and video, publish dialog, owner In review notice, admin queue and review page, send back with reason and note, owner Changes needed, Submit again, approve, own same-address comparison; no console errors

## Open points (from the reviewer, need a decision)
- [NEEDS CLARIFICATION] Another user could guess an other listing's values by changing a draft and pressing Publish repeatedly (the comparison names the differing details without saving anything). Options: rate-limit, or show the comparison only after "Submit for review".
- [NEEDS CLARIFICATION] Wording: LST-020 says "Looks AI-generated", while LST-020 (first scenario) and MNG-006 say "Possibly AI-generated"; the code uses "Possibly AI-generated".
- [NEEDS CLARIFICATION] A video that failed to process blocks publishing until it is removed (LST-019 says a video is never needed to publish).
- Known limits: checks run one at a time (free-tier limits), so many uploads at once can take longer than a minute; the admin queue reads at most 1,000 listings; addresses written only in non-Latin script are not compared.

## Proof
`pnpm test` → apps/api: Test Files 4 passed (4), Tests 94 passed (94). `pnpm typecheck` → shared, api, web: Done (no errors).
