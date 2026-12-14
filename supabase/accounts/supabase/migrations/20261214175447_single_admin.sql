-- Fail closed until an operator authorizes one synthetic Auth alias.
begin;
create table if not exists nk_accounts.administrator (
 singleton boolean primary key default true check(singleton),
 alias_hash text not null check(alias_hash ~ '^[0-9a-f]{64}$'),
 deadline timestamptz not null default now()+interval '5 minutes',
 subject uuid unique references auth.users(id)
);
alter table nk_accounts.administrator enable row level security;
revoke all on nk_accounts.administrator from public,anon,authenticated;
-- Even a previous application deployment cannot open public registration.
delete from nk_accounts.admissions;
alter table nk_accounts.admissions drop constraint if exists registration_closed;
alter table nk_accounts.admissions add constraint registration_closed check(false);
drop trigger if exists nk_account_admission on auth.users;
create or replace function nk_accounts.require_reservation() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
 update nk_accounts.administrator set subject=new.id
 where subject is null and deadline>clock_timestamp()
 and alias_hash=encode(sha256(convert_to(new.email,'UTF8')),'hex');
 if not found then raise insufficient_privilege; end if;
 return new;
end $$;
revoke all on function nk_accounts.require_reservation() from public,anon,authenticated;
create trigger nk_account_admission after insert on auth.users
 for each row execute function nk_accounts.require_reservation();

lock table nk_accounts.sessions in access exclusive mode;
delete from nk_accounts.sessions s where not exists
 (select from nk_accounts.administrator a where a.subject=s.subject);
alter table nk_accounts.sessions drop constraint if exists administrator_only;
alter table nk_accounts.sessions add constraint administrator_only foreign key(subject)
 references nk_accounts.administrator(subject);
-- Keep historical object ownership intact. Retired identities cannot read backup objects.
create or replace function nk_accounts.can_store(path text,writing boolean)
returns boolean language sql stable security definer set search_path='' as $$
 select exists(select from nk_accounts.editions e
 join nk_accounts.administrator a on a.subject=e.author
 where e.author=auth.uid() and path=e.object_id::text and (not writing or e.checksum is null))
$$;
notify pgrst,'reload schema';
commit;
