-- CHG-002 Phase 1 schema (ADR-0006). See docs/plan/phase1-plan.md section 2.
create extension if not exists postgis;
create extension if not exists citext;

create or replace function touch_updated_at() returns trigger language plpgsql as $$
begin new.updated_at = now(); return new; end $$;

-- ---------- Master / reference data ----------
create table roles (
  id smallint generated always as identity primary key,
  code text not null unique, name text not null, sort_order int not null default 0,
  is_active boolean not null default true, created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table property_categories (like roles including all);
create table listing_purposes     (like roles including all);
create table listing_statuses     (like roles including all);
create table furnishing_types     (like roles including all);
create table facing_directions    (like roles including all);
create table construction_statuses(like roles including all);
create table ownership_types      (like roles including all);
create table documentation_statuses(like roles including all);
create table document_types       (like roles including all);
create table charge_frequencies   (like roles including all);
create table amenity_groups       (like roles including all);

create table area_units (
  id smallint generated always as identity primary key,
  code text not null unique, name text not null, short_name text not null,
  sq_ft_factor numeric(14,6) not null check (sq_ft_factor > 0),
  sort_order int not null default 0, is_active boolean not null default true,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);

create table property_types (
  id smallint generated always as identity primary key,
  category_id smallint not null references property_categories(id),
  code text not null unique, name text not null, sort_order int not null default 0,
  is_active boolean not null default true, created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table property_type_purposes (
  type_id smallint not null references property_types(id) on delete cascade,
  purpose_id smallint not null references listing_purposes(id) on delete cascade,
  primary key (type_id, purpose_id)
);

-- Detail fields that vary by property type (LST-005). Code = column in listing_specifications.
create table detail_fields (
  id smallint generated always as identity primary key,
  code text not null unique, label text not null,
  input_kind text not null check (input_kind in ('area','integer','select','date')),
  help_text text, sort_order int not null default 0,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table property_type_fields (
  type_id smallint not null references property_types(id) on delete cascade,
  field_id smallint not null references detail_fields(id) on delete cascade,
  is_required boolean not null default false,
  primary key (type_id, field_id)
);

create table amenities (
  id smallint generated always as identity primary key,
  group_id smallint not null references amenity_groups(id),
  code text not null unique, name text not null, icon text, sort_order int not null default 0,
  is_active boolean not null default true, created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table amenity_categories (
  amenity_id smallint not null references amenities(id) on delete cascade,
  category_id smallint not null references property_categories(id) on delete cascade,
  primary key (amenity_id, category_id)
);

create table countries (
  id smallint generated always as identity primary key,
  code text not null unique, name text not null, is_active boolean not null default true,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table states (
  id smallint generated always as identity primary key,
  country_id smallint not null references countries(id),
  code text not null unique, name text not null, is_active boolean not null default true,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  unique (country_id, name)
);
create table cities (
  id int generated always as identity primary key,
  state_id smallint not null references states(id),
  name text not null, is_active boolean not null default true,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  unique (state_id, name)
);
create table localities (
  id int generated always as identity primary key,
  city_id int not null references cities(id),
  name text not null, aliases text[] not null default '{}', is_active boolean not null default true,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  unique (city_id, name)
);

-- ---------- Users ----------
create table users (
  id bigint generated always as identity primary key,
  role_id smallint not null references roles(id),
  full_name text not null check (length(full_name) between 2 and 100),
  email citext not null unique,
  mobile text not null unique check (mobile ~ '^[6-9][0-9]{9}$'),
  password_hash text not null,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table broker_profiles (
  user_id bigint primary key references users(id) on delete cascade,
  agency_name text not null, business_address text not null,
  city_id int references cities(id),
  business_phone text not null, business_email citext, rera_agent_number text,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table user_consents (
  id bigint generated always as identity primary key,
  user_id bigint not null references users(id) on delete cascade,
  purpose text not null, version text not null, accepted_at timestamptz not null default now()
);
create table sessions (
  id_hash text primary key,
  user_id bigint not null references users(id) on delete cascade,
  expires_at timestamptz not null, created_at timestamptz not null default now()
);
create index sessions_user on sessions(user_id);
create table password_reset_tokens (
  token_hash text primary key,
  user_id bigint not null references users(id) on delete cascade,
  expires_at timestamptz not null, used_at timestamptz, created_at timestamptz not null default now()
);
create table login_attempts (                         -- AUTH-006: failed attempts only
  id bigint generated always as identity primary key,
  key text not null, created_at timestamptz not null default now()
);
create index login_attempts_key on login_attempts(key, created_at);

-- ---------- Listings ----------
create sequence listing_ref_seq start 100001;
create table listings (
  id bigint generated always as identity primary key,
  ref text not null unique default ('PR-' || nextval('listing_ref_seq')),    -- LST-014
  user_id bigint not null references users(id) on delete cascade,
  category_id smallint references property_categories(id),
  type_id smallint references property_types(id),
  purpose_id smallint references listing_purposes(id),
  status_id smallint not null references listing_statuses(id),
  title text, description text,
  published_at timestamptz,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create index listings_user_status on listings(user_id, status_id);
create index listings_type on listings(type_id);
create index listings_purpose on listings(purpose_id);

create table listing_locations (
  listing_id bigint primary key references listings(id) on delete cascade,
  locality_id int references localities(id),
  sub_locality text, address text, landmark text, pin text,
  location geography(Point, 4326),
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create index listing_locations_locality on listing_locations(locality_id);

create table listing_specifications (
  listing_id bigint primary key references listings(id) on delete cascade,
  area_unit_id smallint references area_units(id),
  built_up_area numeric(12,2), carpet_area numeric(12,2), super_built_up_area numeric(12,2), plot_area numeric(14,2), -- in sq ft
  bedrooms smallint, bathrooms smallint, balconies smallint,
  floor_no smallint, total_floors smallint, age_years smallint,
  facing_id smallint references facing_directions(id),
  covered_parking smallint, open_parking smallint,
  furnishing_id smallint references furnishing_types(id),
  construction_status_id smallint references construction_statuses(id),
  possession_date date, available_from date,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);

create table listing_pricing (
  listing_id bigint primary key references listings(id) on delete cascade,
  sale_price bigint check (sale_price > 0),
  monthly_rent bigint check (monthly_rent > 0),
  security_deposit bigint check (security_deposit >= 0),
  maintenance_monthly bigint check (maintenance_monthly >= 0),
  maintenance_included boolean not null default false,
  lease_period_months smallint, lock_in_months smallint,
  negotiable boolean,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);

create table listing_charges (
  id bigint generated always as identity primary key,
  listing_id bigint not null references listings(id) on delete cascade,
  name text not null, amount bigint not null check (amount > 0),
  frequency_id smallint not null references charge_frequencies(id),
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create index listing_charges_listing on listing_charges(listing_id);

create table listing_amenities (
  listing_id bigint not null references listings(id) on delete cascade,
  amenity_id smallint not null references amenities(id),
  created_at timestamptz not null default now(),
  primary key (listing_id, amenity_id)
);

create table listing_images (
  id bigint generated always as identity primary key,
  listing_id bigint not null references listings(id) on delete cascade,
  path text not null, thumb_path text not null,
  width int not null, height int not null, bytes int not null,
  sort_order int not null default 0, is_cover boolean not null default false,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create index listing_images_listing on listing_images(listing_id, sort_order);
create unique index listing_images_one_cover on listing_images(listing_id) where is_cover;

create table listing_documents (
  id bigint generated always as identity primary key,
  listing_id bigint not null references listings(id) on delete cascade,
  document_type_id smallint not null references document_types(id),
  path text not null, original_name text not null, mime text not null, bytes int not null,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create index listing_documents_listing on listing_documents(listing_id);

create table listing_legal (
  listing_id bigint primary key references listings(id) on delete cascade,
  ownership_type_id smallint references ownership_types(id),
  documentation_status_id smallint references documentation_statuses(id),
  rera_number text, property_identifier text, remarks text,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);

create table listing_owner_details (                -- LST-012, broker listings only
  listing_id bigint primary key references listings(id) on delete cascade,
  owner_name text, owner_mobile text, owner_authorised boolean not null default false,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);

-- updated_at triggers on every table that has the column
do $$ declare t text; begin
  for t in select table_name from information_schema.columns
           where table_schema = 'public' and column_name = 'updated_at' loop
    execute format('create trigger touch before update on %I for each row execute function touch_updated_at()', t);
  end loop;
end $$;
