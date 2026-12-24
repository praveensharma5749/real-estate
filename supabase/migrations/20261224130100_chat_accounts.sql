-- CHG-011 (ADR-0011): accounts made in WhatsApp have a verified mobile number, but no email or password.
alter table users alter column email drop not null, alter column password_hash drop not null,
  add column mobile_verified_at timestamptz,
  add constraint users_can_sign_in check (password_hash is null or email is not null);

alter table wa_contacts add column user_id bigint unique references users(id) on delete set null;   -- BR-007: set only after proof

-- CAC-002: one row per code sent; also the record the sending limits count
create table chat_codes (
  id bigint generated always as identity primary key,
  contact_id bigint not null references wa_contacts(id) on delete cascade,
  mobile text not null, code_hash text not null,
  attempts smallint not null default 0,
  expires_at timestamptz not null, used_at timestamptz,
  created_at timestamptz not null default now()
);
create index chat_codes_contact on chat_codes (contact_id, id desc);
create index chat_codes_mobile on chat_codes (mobile, created_at);

-- CAC-004 connect: a web account confirms this chat. CAC-005 login: this chat opens its own account on the web.
create table chat_links (
  token_hash text primary key,
  kind text not null check (kind in ('login', 'connect')),
  contact_id bigint not null references wa_contacts(id) on delete cascade,
  user_id bigint not null references users(id) on delete cascade,
  expires_at timestamptz not null, used_at timestamptz,
  created_at timestamptz not null default now()
);
alter table chat_codes enable row level security;
alter table chat_links enable row level security;
