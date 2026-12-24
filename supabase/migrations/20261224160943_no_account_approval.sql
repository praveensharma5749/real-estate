-- CHG-014 (AUTH-004, D14): accounts need no admin approval. Every account becomes approved, and so does every new one.
-- The column, its reason and the account_reviews history stay, unused, so no data is lost (A36); the code no longer reads them.
-- Rollback: alter the default back to 'pending' (the earlier statuses are kept in account_reviews).
update users set approval_status = 'approved', approval_reason = null where approval_status <> 'approved';
alter table users alter column approval_status set default 'approved';
drop index if exists users_approval_status_idx;   -- only the Pending queue used it
