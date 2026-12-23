-- CHG-005 (ADR-0009): review statuses, admin accounts, property video, AI-check results, review history.

-- BR-005: In review and Changes needed
insert into listing_statuses (code, name, sort_order) values ('in_review', 'In review', 6), ('changes_needed', 'Changes needed', 7);

-- ADM-001: admins are separate from sellers and brokers
create table admins (
  id bigint generated always as identity primary key,
  username citext not null unique,
  password_hash text not null,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table admin_sessions (
  id_hash text primary key,
  admin_id bigint not null references admins(id) on delete cascade,
  expires_at timestamptz not null, created_at timestamptz not null default now()
);
create trigger touch before update on admins for each row execute function touch_updated_at();

-- LST-020: AI-check result per photo. Photos uploaded before CHG-005 count as checked (PRD A20).
alter table listing_images
  add column ai_status text not null default 'pending' check (ai_status in ('pending', 'clear', 'flagged', 'error')),
  add column ai_reason text;
update listing_images set ai_status = 'clear';

-- LST-019: one video per listing
create table listing_videos (
  id bigint generated always as identity primary key,
  listing_id bigint not null unique references listings(id) on delete cascade,
  status text not null default 'processing' check (status in ('processing', 'ready', 'failed')),
  path text, poster_path text,
  duration_sec numeric(6,1) not null, bytes bigint, width int, height int,
  ai_status text not null default 'pending' check (ai_status in ('pending', 'clear', 'flagged', 'error')),
  ai_reason text, error text,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create trigger touch before update on listing_videos for each row execute function touch_updated_at();

-- ADM-004: every submission and decision
create table listing_reviews (
  id bigint generated always as identity primary key,
  listing_id bigint not null references listings(id) on delete cascade,
  action text not null check (action in ('submitted', 'approved', 'rejected')),
  actor text not null check (actor in ('owner', 'system', 'admin')),
  admin_id bigint references admins(id) on delete set null,
  reasons text[] not null default '{}',
  note text,
  duplicate_ids bigint[] not null default '{}',
  created_at timestamptz not null default now()
);
create index listing_reviews_listing on listing_reviews(listing_id, created_at desc);

-- LST-021: same-address lookup
create index listing_locations_address on listing_locations (locality_id, (regexp_replace(lower(address), '[^a-z0-9]', '', 'g')));
