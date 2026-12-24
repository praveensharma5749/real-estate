-- CHG-009 (ADR-0010): WhatsApp contacts, saved events, messages, consents, notifications.
-- Separate from `users` until a person links them (BR-007).

create table wa_contacts (
  id bigint generated always as identity primary key,
  wa_user_id text unique,                              -- Meta's business-scoped user ID; may be missing on old events
  phone text unique,                                   -- digits with country code; may be missing (usernames)
  profile_name text,
  language text not null default 'en' check (language in ('en', 'hi')),
  first_ad jsonb,                                      -- WAC-005: ad that started the chat
  last_inbound_at timestamptz,                         -- the 24-hour window counts from here
  agent_requested_at timestamptz,                      -- CNV-008
  blocked_at timestamptz,                              -- CNV-009
  erase_requested_at timestamptz,                      -- CNV-007: deleted once the last message is out
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  check (wa_user_id is not null or phone is not null)
);

-- CNV-002: one session per contact. No row = nothing in progress.
create table wa_conversations (
  contact_id bigint primary key references wa_contacts(id) on delete cascade,
  flow text not null, step text not null,
  answers jsonb not null default '{}',
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);

-- WAC-003/004: every event from Meta, saved before any work. `key` drops repeats.
create table wa_events (
  id bigint generated always as identity primary key,
  key text not null unique,
  kind text not null check (kind in ('message', 'status')),
  contact_id bigint references wa_contacts(id) on delete set null,   -- messages only
  payload jsonb,                                       -- emptied for secret answers and deleted contacts
  status text not null default 'new' check (status in ('new', 'done', 'failed')),
  attempts smallint not null default 0, next_try_at timestamptz not null default now(), error text,
  received_at timestamptz not null default now()
);
create index wa_events_waiting on wa_events (contact_id, id) where status = 'new';
create index wa_events_received on wa_events (received_at);

-- Both directions. Outgoing rows are saved as 'queued' and then sent in id order (WAC-007).
create table wa_messages (
  id bigint generated always as identity primary key,
  contact_id bigint not null references wa_contacts(id) on delete cascade,
  direction text not null check (direction in ('in', 'out')),
  wa_message_id text unique,
  body text,                                           -- readable text; '[hidden]' for secret answers
  content jsonb,                                       -- outgoing: the exact WhatsApp message
  category text check (category in ('service', 'utility', 'marketing', 'authentication')),
  template text,
  status text not null check (status in ('received', 'queued', 'sent', 'delivered', 'read', 'failed')),
  cost numeric(10,4) not null default 0,               -- expected, rupees before GST (NTF-004, BR-008)
  attempts smallint not null default 0, next_try_at timestamptz not null default now(), error text,
  sent_at timestamptz,
  created_at timestamptz not null default now()
);
create index wa_messages_contact on wa_messages (contact_id, id);
create index wa_messages_queued on wa_messages (contact_id, id) where status = 'queued';
create index wa_messages_sent on wa_messages (sent_at) where direction = 'out';

-- CNV-004/005: a log, never changed; the newest row per purpose is the current answer.
create table wa_consents (
  id bigint generated always as identity primary key,
  contact_id bigint not null references wa_contacts(id) on delete cascade,
  purpose text not null check (purpose in ('privacy', 'age_18_plus', 'alerts')),
  granted boolean not null, version text not null, language text not null,
  created_at timestamptz not null default now()
);
create index wa_consents_contact on wa_consents (contact_id, purpose, id desc);

create table wa_notifications (
  id bigint generated always as identity primary key,
  contact_id bigint not null references wa_contacts(id) on delete cascade,
  template text not null, params text[] not null default '{}',
  urgent boolean not null default false,
  dedupe_key text not null unique,                     -- NTF-006
  send_after timestamptz not null default now(), expires_at timestamptz,
  status text not null default 'waiting' check (status in ('waiting', 'sent', 'skipped')),
  reason text,                                         -- why it was skipped or is waiting
  message_id bigint references wa_messages(id) on delete set null, sent_at timestamptz,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create index wa_notifications_due on wa_notifications (send_after) where status = 'waiting';

-- NTF-008: Meta's approval status. No row = not submitted.
create table wa_templates (
  name text not null, language text not null check (language in ('en', 'hi')),
  status text not null check (status in ('submitted', 'approved', 'rejected', 'paused')),
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  primary key (name, language)
);

-- NTF-004: Meta's India rates in rupees, before 18% GST.
create table wa_rates (
  category text not null check (category in ('service', 'utility', 'marketing', 'authentication')),
  starts_on date not null, rate numeric(10,4) not null check (rate >= 0),
  created_at timestamptz not null default now(),
  primary key (category, starts_on)
);
insert into wa_rates (category, starts_on, rate) values
  ('service', '2026-10-01', 0.1150), ('utility', '2026-10-01', 0.1150),
  ('authentication', '2026-10-01', 0.1150), ('marketing', '2026-10-01', 0.8631);

do $$ declare t text; begin
  foreach t in array array['wa_contacts','wa_conversations','wa_notifications','wa_templates'] loop
    execute format('create trigger touch before update on %I for each row execute function touch_updated_at()', t);
  end loop;
  -- Chat data is read only by our API. Row security with no rules shuts out Supabase's public data API.
  foreach t in array array['wa_contacts','wa_conversations','wa_events','wa_messages','wa_consents','wa_notifications','wa_templates','wa_rates'] loop
    execute format('alter table %I enable row level security', t);
  end loop;
end $$;
