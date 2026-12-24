-- CHG-012: listing by chat.
-- What the chat already asked and the person skipped, so a draft can be picked up again (CLS-002).
create table chat_drafts (
  listing_id bigint primary key references listings(id) on delete cascade,
  skipped text[] not null default '{}',
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create trigger touch before update on chat_drafts for each row execute function touch_updated_at();

-- CLS-007: a broker passes on the code; the property owner answers from their own number.
create table owner_confirmations (
  code text primary key,
  listing_id bigint not null references listings(id) on delete cascade,
  owner_mobile text not null,
  answer boolean, answered_at timestamptz,
  created_at timestamptz not null default now()
);
create index owner_confirmations_listing on owner_confirmations (listing_id, created_at desc);
alter table chat_drafts enable row level security;
alter table owner_confirmations enable row level security;
