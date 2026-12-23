-- CHG-007: possible duplicate listings (LST-021 to LST-024, ADM-007).

-- The "Possibly duplicate" tag: set when the listing is submitted with a duplicate reason, cleared by the admin
alter table listings add column possible_duplicate boolean not null default false;
update listings l set possible_duplicate = true
  from listing_statuses s
  where s.id = l.status_id and s.code in ('in_review', 'changes_needed')
    and exists (select 1 from listing_reviews r where r.listing_id = l.id and r.action = 'submitted' and cardinality(r.duplicate_ids) > 0
                and r.id = (select max(id) from listing_reviews x where x.listing_id = l.id and x.action = 'submitted'));

-- ADM-007: pairs the admin marked "Not a duplicate" (smaller id first); they are never flagged against each other again
create table duplicate_clears (
  listing_id bigint not null references listings(id) on delete cascade,
  other_id bigint not null references listings(id) on delete cascade,
  admin_id bigint references admins(id) on delete set null,
  created_at timestamptz not null default now(),
  primary key (listing_id, other_id),
  check (listing_id < other_id)
);
create index duplicate_clears_other on duplicate_clears(other_id);

-- ADM-004: the "Not a duplicate" decision is part of the history
alter table listing_reviews drop constraint listing_reviews_action_check;
alter table listing_reviews add constraint listing_reviews_action_check check (action in ('submitted', 'approved', 'rejected', 'not_duplicate'));
