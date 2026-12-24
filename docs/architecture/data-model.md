# Data model — Real Estate IQ Phase 1

Source of truth: `supabase/migrations/` (this page is a picture of it; if they differ, the migrations win).
Decision record: [ADR-0006 normalised listing data](adr/0006-normalised-listing-data.md).

39 tables in three groups: **master data** (lookup lists the forms use), **users & auth**, and **listings**
(one core row plus one-to-one and one-to-many child tables). Every table with `updated_at` has a trigger that sets it.

## 1. Listings and users

```mermaid
erDiagram
  roles ||--o{ users : "role_id"
  users ||--o| broker_profiles : "user_id (brokers only)"
  users ||--o{ user_consents : ""
  users ||--o{ sessions : ""
  users ||--o{ password_reset_tokens : ""
  users ||--o{ listings : "owns"
  cities |o--o{ broker_profiles : "city_id"

  listings ||--o| listing_locations : "1:1"
  listings ||--o| listing_specifications : "1:1"
  listings ||--o| listing_pricing : "1:1"
  listings ||--o| listing_legal : "1:1"
  listings ||--o| listing_owner_details : "1:1 (broker)"
  listings ||--o{ listing_charges : "1:n"
  listings ||--o{ listing_amenities : "1:n"
  listings ||--o{ listing_images : "1:n"
  listings ||--o{ listing_documents : "1:n"
  listings ||--o| listing_videos : "0..1 (LST-019)"
  listings ||--o{ listing_reviews : "review history (ADM-004)"
  admins ||--o{ admin_sessions : ""
  users ||--o{ account_reviews : "old approval history (unused since CHG-014)"
  admins ||--o{ account_reviews : "admin_id"
  admins |o--o{ listing_reviews : "admin_id"
  listings ||--o{ duplicate_clears : "pairs marked Not a duplicate (ADM-007)"

  users {
    bigint id PK
    smallint role_id FK
    text full_name
    citext email UK
    text mobile UK "10 digits, 6-9 start"
    text password_hash "scrypt"
    text approval_status "unused since CHG-014: always approved"
    text approval_reason "unused since CHG-014"
  }
  account_reviews {
    bigint id PK
    bigint user_id FK
    text action "approved, rejected"
    bigint admin_id FK
    text reason
  }
  broker_profiles {
    bigint user_id PK
    text agency_name
    text business_address
    int city_id FK
    text business_phone
    citext business_email
    text rera_agent_number
  }
  sessions {
    text id_hash PK "sha256 of cookie"
    bigint user_id FK
    timestamptz expires_at
  }
  password_reset_tokens {
    text token_hash PK
    bigint user_id FK
    timestamptz expires_at
    timestamptz used_at
  }
  user_consents {
    bigint id PK
    bigint user_id FK
    text purpose
    text version
  }
  listings {
    bigint id PK
    text ref UK "PR-100001..."
    bigint user_id FK
    smallint category_id FK
    smallint type_id FK
    smallint purpose_id FK
    smallint status_id FK
    text title
    text description
    boolean possible_duplicate "tag until the admin clears it (CHG-007)"
    timestamptz published_at
  }
  listing_locations {
    bigint listing_id PK
    int locality_id FK
    text sub_locality
    text address
    text landmark
    text pin
    geography location "PostGIS point"
  }
  listing_specifications {
    bigint listing_id PK
    smallint area_unit_id FK "unit shown to user"
    numeric built_up_area "sq ft"
    numeric carpet_area "sq ft"
    numeric super_built_up_area "sq ft"
    numeric plot_area "sq ft"
    smallint bedrooms
    smallint bathrooms
    smallint balconies
    smallint floor_no
    smallint total_floors
    smallint age_years
    smallint facing_id FK
    smallint furnishing_id FK
    smallint construction_status_id FK
    date possession_date
    date available_from
  }
  listing_pricing {
    bigint listing_id PK
    bigint sale_price
    bigint monthly_rent
    bigint security_deposit
    bigint maintenance_monthly
    boolean maintenance_included
    smallint lease_period_months
    smallint lock_in_months
    boolean negotiable
  }
  listing_charges {
    bigint id PK
    bigint listing_id FK
    text name
    bigint amount
    smallint frequency_id FK
  }
  listing_amenities {
    bigint listing_id PK
    smallint amenity_id PK
  }
  listing_images {
    bigint id PK
    bigint listing_id FK
    text path
    text thumb_path
    int sort_order
    boolean is_cover "one per listing"
    bit64 fingerprint "LST-016 duplicate check"
    numeric sharpness "LST-017 blur check"
    text ai_status "pending, clear, flagged, error (LST-020)"
    text ai_reason
  }
  listing_videos {
    bigint id PK
    bigint listing_id FK "unique"
    text status "processing, ready, failed"
    text path "720p MP4"
    text poster_path
    numeric duration_sec
    text ai_status
    text ai_reason
  }
  listing_reviews {
    bigint id PK
    bigint listing_id FK
    text action "submitted, approved, rejected, not_duplicate"
    text actor "owner, system, admin"
    bigint admin_id FK
    text_arr reasons
    text note
    bigint_arr duplicate_ids "possible duplicates (LST-021 to LST-023)"
  }
  duplicate_clears {
    bigint listing_id FK "smaller id"
    bigint other_id FK "larger id"
    bigint admin_id FK
  }
  admins {
    bigint id PK
    text username UK
    text password_hash
  }
  listing_documents {
    bigint id PK
    bigint listing_id FK
    smallint document_type_id FK
    text path
    text original_name
    text mime
  }
  listing_legal {
    bigint listing_id PK
    smallint ownership_type_id FK
    smallint documentation_status_id FK
    text rera_number
    text property_identifier
    text remarks
  }
  listing_owner_details {
    bigint listing_id PK
    text owner_name
    text owner_mobile
    boolean owner_authorised
  }
```

`login_attempts (id, key, created_at)` stands alone: one row per failed login, keyed `user:<id>`, `id:<identifier>` or `ip:<address>`.

## 2. Master data

```mermaid
erDiagram
  property_categories ||--o{ property_types : ""
  property_types ||--o{ property_type_purposes : ""
  listing_purposes ||--o{ property_type_purposes : ""
  property_types ||--o{ property_type_fields : ""
  detail_fields ||--o{ property_type_fields : "is_required"
  amenity_groups ||--o{ amenities : ""
  amenities ||--o{ amenity_categories : ""
  property_categories ||--o{ amenity_categories : ""
  countries ||--o{ states : ""
  states ||--o{ cities : ""
  cities ||--o{ localities : ""
```

| Table | What it holds |
|---|---|
| `property_categories` | Residential, Commercial, Plots |
| `property_types` | Flat, villa, office, shop, residential plot… (each in one category) |
| `property_type_purposes` | Which of Sale / Rent / Lease each type allows |
| `detail_fields`, `property_type_fields` | Which detail fields the wizard shows for each type, and which are required |
| `amenity_groups`, `amenities`, `amenity_categories` | Amenities, their group and icon, and which categories they apply to |
| `area_units` | sq ft, sq m, sq yd, acre, with `sq_ft_factor` (areas are stored in sq ft) |
| `countries`, `states`, `cities`, `localities` | Location hierarchy; cities have a map centre |
| `roles`, `listing_purposes`, `listing_statuses`, `furnishing_types`, `facing_directions`, `construction_statuses`, `ownership_types`, `documentation_statuses`, `document_types`, `charge_frequencies` | Simple lists: `id, code, name, sort_order, is_active` |

## 3. Files

Photos and documents are not in the database. They are in private storage buckets `listing-images` and
`listing-documents`; `listing_images.path` / `listing_documents.path` point to them. Videos and their poster
frames are in `listing-images` too (`listing_videos.path`, `poster_path`).

Listing statuses now include `in_review` and `changes_needed` (CHG-005); `admin_sessions` works like `sessions`.

Property questions (CHG-013, ADR-0012): `property_question_sections`, `property_questions` (text, `is_multiple`),
`property_question_options` (`is_none` marks "None") and `property_question_categories` are master data;
`listing_question_answers (listing_id, question_id, option_id)` holds one row per chosen option, with a foreign key
to `property_question_options (question_id, id)` so an option always belongs to its question.

## WhatsApp bot (CHG-009, ADR-0010)
Separate from `users` until a person links them (BR-007); then `wa_contacts.user_id` is set (CHG-011). pg-boss keeps its own tables in the `pgboss` schema.

```mermaid
erDiagram
  wa_contacts ||--o| wa_conversations : "current step"
  wa_contacts ||--o{ wa_events : "raw events, 7 days"
  wa_contacts ||--o{ wa_messages : "in and out, with cost"
  wa_contacts ||--o{ wa_consents : "log, newest row wins"
  wa_contacts ||--o{ wa_notifications : "planned by us"
  wa_messages |o--o{ wa_notifications : "message_id"
  wa_contacts {
    bigint id PK
    text wa_user_id UK "Meta's user ID, may be missing"
    text phone UK "with country code, may be missing"
    timestamptz last_inbound_at "24-hour window"
  }
```
`wa_templates` (Meta's approval status) and `wa_rates` (price per category from a date) stand alone.
`chat_codes` (SMS codes, hashed) and `chat_links` (one-time web links, hashed) belong to a contact (CHG-011). `chat_drafts` (questions skipped in chat) and
`owner_confirmations` (the property owner's answer to a broker) belong to a listing (CHG-012). Chat accounts have no `email` or `password_hash`.
