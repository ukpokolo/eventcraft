-- Run once if you set the database up with the older schema.sql.
-- Closes direct access with the public key, gives records an owner and
-- replaces the sample account's plain-text password with a hash.
alter table users enable row level security;
alter table events enable row level security;
alter table guests enable row level security;
alter table reminders enable row level security;
alter table templates enable row level security;

alter table events add column if not exists "ownerId" bigint references users(id) on delete cascade;
alter table guests add column if not exists "ownerId" bigint references users(id) on delete cascade;
alter table reminders add column if not exists "ownerId" bigint references users(id) on delete cascade;

-- Existing records go to the sample account.
update events set "ownerId" = (select id from users where email = 'john@eventcraft.com') where "ownerId" is null;
update guests set "ownerId" = (select id from users where email = 'john@eventcraft.com') where "ownerId" is null;
update reminders set "ownerId" = (select id from users where email = 'john@eventcraft.com') where "ownerId" is null;

update users set password = 'scrypt$3966adaa6723de842ea6db6ab7dc04ad$24e28d0ae7d11b054722a3264f158b596d103d3ef8a7cd7e6a6cc48295df6e93ccf2f7d8bd25fda6a1b047a7695045f8117849ea3c1848c224fcd3ebe1760fb8' where email = 'john@eventcraft.com';

-- Any other account still has a plain-text password and can no longer sign in.
-- Remove those rows so their owners can register again.
