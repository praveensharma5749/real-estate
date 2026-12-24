# real-estate

**Real Estate IQ** — Phase 1: a web platform where **property owners (sellers) and brokers** register, list residential,
commercial and land properties for **sale, rent or lease** through a 7-step wizard, and manage them
from a dashboard. An admin console reviews flagged listings, possible duplicates and new accounts.
No buyer side, enquiries or payments in this phase. On WhatsApp, owners and brokers can sign up and list by chat (CHG-009, CHG-011, CHG-012).

Requirements: [docs/product/prd.md](docs/product/prd.md) · Specs: [specs/](specs/) ·
Plan: [docs/plan/phase1-plan.md](docs/plan/phase1-plan.md) · Decisions: [docs/architecture/adr/](docs/architecture/adr/)

## Run it locally (Windows, Docker Desktop running)

```
pnpm install
pnpm exec playwright install chromium   # once, for the browser smoke test
pnpm db:start          # local Supabase (Postgres, storage, test mailbox) in Docker
pnpm env:local         # writes apps/api/.env.local with the local settings
pnpm dev:api           # API on http://localhost:4000   (separate terminal)
pnpm dev:web           # web on http://localhost:3000   (separate terminal)
```

- App: **http://localhost:3000** — register as owner or broker, then add a property.
- Emails (password reset) land in the local test mailbox: **http://localhost:54324**.
- Photo checks and address lookup (CHG-003, ADR-0008) have settings in `apps/api/.env`: `PHOTO_DUP_MAX_DIST` (default 10), `PHOTO_BLUR_MIN` (default 2.5), `GEOCODER_URL` (default OpenStreetMap's public Nominatim, for development only; set your own Nominatim before launch).
- Admin review console (CHG-005, ADR-0009): **http://localhost:3000/admin** — local login `admin` / `12345678` (settings `ADMIN_USERNAME`, `ADMIN_PASSWORD`). Listings with flagged photos/video or tagged **Possibly duplicate** (same address as another listing; CHG-007, CHG-008 — photos are only checked within one user's listings, where a repeat is refused at upload) wait here until approved; only the admin can mark a listing "Not a duplicate". New accounts wait under **Accounts** (CHG-006): until approved, a seller or broker can log in but cannot add or change properties. The console has a left sidebar: Overview, Review queue, Listings (all users) and Accounts (all users, with search).
- Property video (one per listing, up to 2 minutes and 100 MB) is converted with the bundled ffmpeg; nothing to install.
- AI-generated check (LST-020): put a free Gemini key from Google AI Studio in `apps/api/.env` as `GEMINI_API_KEY` (optional `GEMINI_MODEL`, default `gemini-3.5-flash-lite`; `gemini-flash-latest` was often overloaded on the free tier). Without a key every photo and video is marked "AI check could not run" and the listing goes to the admin.
- WhatsApp bot (CHG-009, ADR-0010): works locally with no Meta account. Start the API, then `pnpm bot:chat` in another terminal and write "hi".
  Nothing is sent; SMS codes appear in the API's log; write "photo" for a made-up picture and "pin 26.91 75.74" for a location.
  New accounts wait for you under Admin → Accounts. `pnpm bot:chat 919800000002` is another person. For Meta's test number set the four `WHATSAPP_*` values in `apps/api/.env`
  and point Meta's webhook (field `messages`) at `https://<public address>/webhooks/whatsapp`.
- WhatsApp templates: wording in `apps/api/src/bot/templates.ts`; `pnpm bot:templates` writes the submission sheet [docs/whatsapp-templates.md](docs/whatsapp-templates.md).
- Database (Supabase Studio): **http://localhost:54323/project/default/database/schemas?schema=public** for the diagram, **/project/default/editor** for tables and rows. Written diagram: [docs/architecture/data-model.md](docs/architecture/data-model.md).
- Tests: `pnpm test` (creates a separate `re_test` database). Types: `pnpm typecheck`.
- Reset local data: `pnpm db:reset` (re-applies migrations and master data; deletes all accounts and listings),
  then restart the API so it recreates the storage buckets.

## Working together
- Two developers share this repo. Rules are in [CLAUDE.md](CLAUDE.md) (section Team): one branch per change (`chg-NNN-slug`), pull requests to `main`, next free CHG/ADR number after `git pull`, migrations named with date and time.
- Each developer keeps their own `apps/api/.env` (git-ignored): run `pnpm env:local`, then add your own `GEMINI_API_KEY`.
- Claude Code: `/change` for every behaviour change. After any code change Claude runs the **code-quality** and **test-all** skills; a Stop hook (`.claude/hooks/checks-gate.mjs`) blocks finishing until they ran.
- Full check by hand: `pnpm typecheck && pnpm test && pnpm test:coverage && pnpm test:smoke` (the last needs the API and web running).

## Before launch
- WhatsApp: payment method on file in WhatsApp Manager and billing currency checked; templates approved and marked in `wa_templates`; Hindi wording
  and the privacy notice reviewed (PRD B4, B6); `BOT_TEAM_EMAIL` and `WHATSAPP_NUMBER` set; an SMS service chosen and
  connected in `apps/api/src/bot/start.ts` (ADR-0011; until then chat sign-up is off in production); `DATABASE_URL` a direct or session connection (ADR-0010).
- Real email: put SMTP settings in `apps/api/.env` (names in `apps/api/.env.example`).
- Map tiles: OpenStreetMap's public tiles are for development only (assumption A5).
- Address lookup: point `GEOCODER_URL` at your own Nominatim (ADR-0008); the public server is for development only.
- Admin password: set `ADMIN_PASSWORD` in `apps/api/.env`; the API refuses to start in production with the local default.
- AI check: the Gemini free tier may use uploads to improve Google's products and has low daily limits (ADR-0009, assumption A19); move to a paid key before real users upload.
- Sender address for emails: set `MAIL_FROM` in `apps/api/.env` (default `no-reply@realestateiq.local` is a placeholder).
