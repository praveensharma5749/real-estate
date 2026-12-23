-- CHG-006: admin approval of accounts (AUTH-004, ADM-005, ADM-006).
-- Every account, existing ones included (decision D9), starts as pending.
alter table users add column approval_status text not null default 'pending'
  check (approval_status in ('pending', 'approved', 'rejected'));
alter table users add column approval_reason text;   -- shown to the user while rejected
create index users_approval_status_idx on users (approval_status, created_at);

create table account_reviews (
  id bigint generated always as identity primary key,
  user_id bigint not null references users (id) on delete cascade,
  action text not null check (action in ('approved', 'rejected')),
  admin_id bigint not null references admins (id),
  reason text,
  created_at timestamptz not null default now()
);
create index account_reviews_user_idx on account_reviews (user_id, id);
