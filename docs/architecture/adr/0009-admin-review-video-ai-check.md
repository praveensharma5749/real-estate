# ADR-0009: Admin accounts, video with ffmpeg, AI check with labels + Gemini, background checks in the API
Status: Accepted        Date: 2026-12-23
## Context      CHG-005 adds an admin who approves flagged listings (ADM-001–004, BR-001 changed), one property video (LST-019), an AI-generation check on photos and video (LST-020) and a duplicate-address check (LST-021). The technical design names ffmpeg for walk-through videos and the Gemini API (called from the backend only) for AI work. ADR-0005 covers user login; ADR-0008 puts photo checks in the API.
## Options
**Admin login**
1. Admins are rows in `users` with an admin role. Con: users need an email and an Indian mobile number; an admin could reach seller screens; one mistake in a role check exposes everything.
2. A separate `admins` table, `/admin/login` with a username, its own session cookie and its own routes, using the same scrypt hashing, session and lockout code as ADR-0005. Pro: cleanly separated. Con: a second small login.
**Video**
1. Store the upload as it is. Con: phone videos are large and often HEVC, which many browsers cannot play.
2. `ffmpeg-static` / `ffprobe-static` (npm packages that bring the ffmpeg program, nothing to install): check length, make a 720p H.264 MP4 and a poster frame. Pro: plays everywhere; it is the tool the design names. Con: about 80 MB of packages; converting takes CPU time (done in the background).
**AI check**
1. Labels only (C2PA / IPTC "trainedAlgorithmicMedia" / AI prompt text in the file). Pro: no false alarms, no service. Con: misses files whose labels were removed.
2. Labels + Gemini (a "Flash" model; model name and key are settings): Gemini is asked whether each photo, and the video, looks AI-generated or AI-edited, and why. Pro: catches unlabelled images sometimes; in the chosen stack. Con: can be wrong both ways, so it only flags for the admin; sends media to Google; needs an API key; costs on the paid tier.
3. A paid detection service. Con: outside the stack; cost; media sent to another company.
**Running the checks**
1. Inside the upload request. Con: Gemini and ffmpeg take seconds to a minute; uploads would hang.
2. In the background inside the API process: the upload answers at once with status "checking"; the result is saved on the photo or video row; the page refreshes it. Unfinished checks are restarted when the API starts. Pro: no new service. Con: lost work if the API stops mid-check (restarted on start).
## Decision     Admin option 2; video option 2; AI check option 2 (user choice, 2026-12-23); running option 2.
The admin account `admin` is created from settings `ADMIN_USERNAME` / `ADMIN_PASSWORD` (local default `admin` / `12345678`, user decision D6). The API refuses to start in production with the default password.
Gemini **free tier** for now (user, 2026-12-23). Known risk: on the free tier Google may use what we send to improve its products, and property photos can show faces or house numbers; the technical design says no personal data goes to Gemini. Move to the paid tier (or another provider) before launch. Documents are never sent. The video is checked through 8 still frames, not the video file (smaller, works within free-tier limits).
## Consequences Admin review works without a new service. Photos and video leave our systems for Google. When Gemini is not set up or fails, labels are still checked and the item is marked "AI check could not run", which sends the listing to review (never silently passes). Video uses storage quickly (Supabase free plan: 1 GB).
## Affects      LST-013, LST-019, LST-020, LST-021, MNG-003, MNG-004, MNG-006, DSH-001, ADM-001–004, BR-001, BR-004, BR-005; specs/listings, specs/listing-management, specs/dashboard, specs/admin
