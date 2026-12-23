# CHG-003: Duplicate and blurry photo checks; map pin placed from the address
Status: Done

## Request
User, 2026-12-23:
1. Check uploaded listing photos for duplicates and blur. Brokers may list the same property as someone else, so the
   duplicate rule is: **the same user cannot upload the same photo again**. Other users may use the same photo.
2. Bug: after the address is entered, the map pin should be placed automatically from the address; the user can then move it.
3. Stay inside Phase 1 scope and the selected tech stack. Share the understanding before any development.

## Spec changes
Added to `specs/listings/spec.md` and `docs/product/prd.md`:
- LST-016 Duplicate photos (same user only)
- LST-017 Blurry photos
- LST-018 Map pin placed from the address
- PRD assumptions A9–A12

Nothing removed. LST-004 and LST-009 are unchanged; the new IDs add to them.

## Approach (for review; no code until approved)
- **Photo fingerprint:** when a photo is uploaded, the API (Node, `sharp`, already used for images) shrinks a
  grayscale copy to 9×8 pixels and turns it into a 64-bit fingerprint (a "difference hash"). Copies of the same photo
  that are resized, re-saved or converted to another format give the same or a very close fingerprint.
  The fingerprint is stored on `listing_images` (new column). A new photo is refused if its fingerprint is within
  `PHOTO_DUP_MAX_DIST` bits of any photo on **the same user's** listings (Postgres `bit_count` on the XOR).
  Photos on other users' listings are never compared.
- **Blur score:** the API measures edge sharpness (variance of a Laplacian filter, via `sharp`) on a fixed-size
  grayscale copy and refuses the photo below `PHOTO_BLUR_MIN`. The score is stored on `listing_images`.
- **Address to pin:** the API asks a Nominatim geocoder (named in the technical design) for the address; the web
  form drops the pin there. Development uses the public OpenStreetMap Nominatim server
  (at most 1 lookup per second, results cached, generic app name in the request, no user details sent).
  Before launch this points at our own Nominatim, as the technical design plans. The geocoder URL is a setting.
- No new npm packages, no new service to install, no Python worker.

## Needs an ADR first
Yes. ADR-0002 deferred duplicate-photo checks to the Python media worker and dropped Nominatim. This change
(a) does the photo checks in the API with `sharp`, and (b) adds Nominatim, using the public server while developing,
which sends typed addresses to OpenStreetMap's server (BR-004 keeps addresses private to the owner).

## Out of scope (not in this change)
AI-generated or edited image detection; duplicate checks across different users; watermark, phone-number or text
detection (OCR); face blurring; room tagging; automatic cover choice; admin review of reused photos; address
autocomplete while typing; self-hosting Nominatim.

## Tasks
- [x] ADR-0008 photo checks in the API and Nominatim for address lookup (ADR-0002 status line updated)
- [x] Failing tests first: `apps/api/test/photos-and-pin.test.ts` (LST-016, LST-017, LST-018); test pictures made unique and sharp in `test/helpers.ts`
- [x] Migration `20261223000005_photo_checks.sql`: `listing_images.fingerprint bit(64)`, `listing_images.sharpness` (applied locally with `supabase migration up`, data kept)
- [x] API: `src/photos.ts` (fingerprint, sharpness), checks in image upload (`routes/files.ts`), `GET /api/v1/geocode` (`routes/geocode.ts`, `src/geocode.ts`), settings in `config.ts`
- [x] Web: auto pin, manual flag and "Place pin from address" button (`wizard/steps.tsx`); `MapPin` moves for a new value. Refused photos already show the server reason.
- [x] Thresholds measured on sample photos (PRD A9): copies ≤ 9 bits apart, different photos and 10 %-panned shots ≥ 20; sharp ≥ 9.9, blurred ≤ 1.8 → limits 10 and 2.5
- [x] Docs: PRD A9/A12, README settings and before-launch note, data model, `.env.example` names
- [x] Reviewer pass. Fixed: files left in storage when an upload fails part-way; damaged image gave 500 (now 400); locality not tried when the address lookup errors; 5 s total lookup limit; late lookup after leaving the step ignored; mistyped threshold settings fall back to defaults; photo limit re-checked inside the per-user lock; same-room shots test added.
  Not fixed (minor): no unit tests for the Nominatim client's 1-per-second queue and cache; no automated UI test (checked in a browser instead); the lookup has no per-user rate limit (shared 1-per-second queue).

## Proof
- `pnpm test` → apps/api: Test Files 3 passed (3), Tests 66 passed (66)
- `pnpm typecheck` → shared, api, web: Done, no errors
- Browser (Playwright, desktop): address typed → "Pin placed from your address" and pin on Amrapali Marg; after a map click, a new address does not move the pin; "Place pin from address" moves it; uploading 5 files → 3 accepted, `r1-copy.jpg: This photo is already on this listing`, `blurry.jpg: This photo is too blurry. Please upload a sharper one.`; no console errors
- Live lookup on the public server: "B-12, Amrapali Marg, Vaishali Nagar, Jaipur…" → 26.9115, 75.7411 (about 5 km from the city centre)
