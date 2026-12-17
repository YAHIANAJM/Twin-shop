-- A user created with a temporary password (first Director, or any account the Director creates / resets)
-- must choose their own password at the next sign-in.
alter table users add column must_change_password boolean not null default false;

-- Today the only account is the first Director, whose password is the temporary one from the seed.
update users set must_change_password = true;
