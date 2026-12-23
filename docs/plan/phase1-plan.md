# Phase 1 architecture and build plan
Requirement IDs refer to docs/product/prd.md. Decisions: ADR-0004..0007.

## 1. Layers
| Layer | Choice |
|---|---|
| Web | Next.js 16 (App Router), Tailwind CSS 4, own components, Lucide icons, self-hosted fonts (ADR-0007), MapLibre map pin |
| API | Node + TypeScript + Fastify, REST under `/api/v1`, Zod validation shared with the web (`packages/shared`) |
| Auth | Own: scrypt hashes, hashed session ids in http-only cookie, email reset links (ADR-0005) |
| Database | PostgreSQL (Supabase local) + PostGIS; migrations + seed in `supabase/` |
| Files | Supabase Storage, private buckets `listing-images`, `listing-documents`; served only through API checks; `sharp` → WebP + thumbnail |
| Email | Nodemailer → SMTP; locally Supabase's test mailbox (Mailpit) at http://localhost:54324 |
| Config | `apps/api/.env` (your values) + `.env.local` (generated local settings); nothing secret in the web bundle |

## 2. Database (normalised; master data seeded)
**Master / reference** (all have `id`, `code` unique, `name`, `sort_order`, `is_active`):
`roles` (seller, broker) · `property_categories` (residential, commercial, land) ·
`property_types` (category_id; flat/apartment, builder floor, independent house, villa, studio,
penthouse, office space, shop/showroom, warehouse/godown, co-working, residential plot,
commercial plot, agricultural land) · `listing_purposes` (sale, rent, lease) ·
`property_type_purposes` (type_id, purpose_id) · `detail_fields` (code, label, input kind, unit
kind, help text) · `property_type_fields` (type_id, field_id, is_required, sort_order) ·
`listing_statuses` (draft, active, inactive, sold, rented) · `furnishing_types` · `facing_directions`
(8) · `area_units` (sq_ft, sq_m, sq_yd, acre with factor to sq ft) · `construction_statuses` (ready,
under construction) · `ownership_types` (freehold, leasehold, co-operative society, power of
attorney) · `documentation_statuses` · `document_types` (sale deed, allotment letter, property tax
receipt, electricity bill, approved plan/layout, RERA certificate, NOC, occupancy certificate,
other) · `amenity_groups` · `amenities` (group_id) · `amenity_categories` (amenity_id, category_id)
· `charge_frequencies` (one-time, monthly, yearly) · `countries` · `states` (country_id) · `cities`
(state_id) · `localities` (city_id, name, aliases[]).

**Users**: `users` (id, role_id, full_name, email citext unique, mobile unique, password_hash,
created_at, updated_at, deleted_at) · `broker_profiles` (user_id PK, agency_name,
business_address, city_id, business_phone, business_email, rera_agent_number) · `user_consents`
(user_id, purpose, version, accepted_at) · `sessions` (id_hash, user_id, expires_at) ·
`password_reset_tokens` (token_hash, user_id, expires_at, used_at) · `login_attempts` (key, at).

**Listings**: `listings` (id, ref unique, user_id, category_id, type_id, purpose_id, status_id,
title, description, published_at, created_at, updated_at) ·
`listing_locations` (listing_id PK, locality_id → city/state/country, sub_locality, address,
landmark, pin, location geography) ·
`listing_specifications` (listing_id PK, area columns in sq ft + area_unit_id, bedrooms,
bathrooms, balconies, floor_no, total_floors, age_years, facing_id, covered_parking,
open_parking, furnishing_id, construction_status_id, possession_date, available_from) ·
`listing_pricing` (listing_id PK, sale_price, monthly_rent, security_deposit,
maintenance_monthly, maintenance_included, lease_period_months, lock_in_months, negotiable) ·
`listing_charges` (id, listing_id, name, amount, frequency_id) ·
`listing_amenities` (listing_id, amenity_id PK both) ·
`listing_images` (id, listing_id, path, thumb_path, width, height, bytes, sort_order, is_cover;
one cover per listing by unique partial index) ·
`listing_documents` (id, listing_id, document_type_id, path, original_name, mime, bytes) ·
`listing_legal` (listing_id PK, ownership_type_id, documentation_status_id, rera_number,
property_identifier, remarks) ·
`listing_owner_details` (listing_id PK, owner_name, owner_mobile, owner_authorised) — broker only.
All child tables `on delete cascade`; indexes on user_id+status, type, purpose, locality; all
tables have created/updated timestamps.

## 3. API (all under /api/v1; JSON; 401/403/404/400-with-field-errors)
- Auth: `POST auth/register`, `POST auth/login`, `POST auth/logout`, `GET auth/session`,
  `POST auth/forgot-password`, `POST auth/reset-password`
- Profile: `GET/PATCH me`, `POST me/email`, `POST me/password`, `POST me/delete`
- Master data: `GET meta` (categories, types with their fields and purposes, statuses, units,
  amenities, …), `GET meta/states?country=`, `GET meta/cities?state=`, `GET meta/localities?city=`
- Dashboard: `GET dashboard`
- Listings: `GET listings` (search, filters, paging, sort), `POST listings`, `GET/PUT/DELETE
  listings/:id`, `POST listings/:id/publish`, `POST listings/:id/status`
- Images: `POST listings/:id/images`, `DELETE …/images/:imageId`, `PUT …/images/order`,
  `PUT …/images/:imageId/cover`, `GET images/:id(?size=thumb)`
- Documents: `POST listings/:id/documents`, `DELETE …/documents/:docId`, `GET documents/:id`

## 4. Screens
Landing `/` · Register `/register` (Seller | Broker) · Login `/login` · Forgot / reset password ·
App shell with side navigation (desktop) / bottom bar (mobile): Dashboard `/dashboard`, My
properties `/properties` (grid/list, search, filters), Property detail `/properties/[id]`, Add /
edit wizard `/properties/new`, `/properties/[id]/edit`, Profile & settings `/account`.

## 5. Design direction (ADR-0007)
Deep teal-green brand with warm sand accent on soft off-white; dark ink text; "Plus Jakarta Sans"
headings + "Inter" body; 8-pt spacing; 12–16 px radii; layered soft shadows; photography-led
landing with overlapping property-card visuals; stepper wizard with sticky summary; skeleton loading,
empty states with illustrations-by-icon, toast notifications, confirm dialogs.

## 6. Removed from v1 (user decision D1)
WhatsApp handler, simulator, search, enquiries, admin, public pages, v1 schema and tests. A clean
migration replaces the v1 schema (local sample data is lost).

## 7. Build order (each: failing tests → code → passing)
1. Remove v1; new migration + seed; shared validation package.
2. Auth + profile API (AUTH, PRF) with tests; email via local mailbox.
3. Master data + listings + images + documents API (LST, MNG, DSH) with tests.
4. Design system + landing + auth screens.
5. Dashboard, properties list/detail, wizard, account screens.
6. Browser check of every screen at phone/tablet/desktop sizes; reviewer pass against the specs.
