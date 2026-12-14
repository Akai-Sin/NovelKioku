-- Account-only extension. Install after validating the target, outside the archive ledger.
begin;
create schema if not exists nk_accounts;
revoke all on schema nk_accounts from public, anon, authenticated;
create table if not exists nk_accounts.settings (
 singleton boolean primary key check (singleton), fingerprint text not null check(fingerprint ~ '^[0-9a-f]{64}$')
);
create table if not exists nk_accounts.sessions (
 digest text primary key, subject uuid not null references auth.users(id) on delete cascade,
 sealed text not null, expires timestamptz not null
);
create table if not exists nk_accounts.shelf (
 subject uuid not null references auth.users(id) on delete cascade,
 book integer not null check (book between 1001 and 1006), primary key(subject, book)
);
create table if not exists nk_accounts.admissions (
 alias text primary key, expires timestamptz not null
);
alter table nk_accounts.admissions enable row level security;
create table if not exists nk_accounts.attempts (
 bucket text primary key, expires timestamptz not null, hits integer not null
);
revoke all on all tables in schema nk_accounts from public, anon, authenticated;
alter table nk_accounts.settings enable row level security;
alter table nk_accounts.sessions enable row level security;
alter table nk_accounts.shelf enable row level security;
alter table nk_accounts.attempts enable row level security;

-- RPC has no archive grants. A session digest binds every shelf operation.
create or replace function public.nk_account_v1(proof text, op text, handle text, payload jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
 principal uuid;
 box text;
 n integer;
begin
 if proof is null or not exists (select 1 from nk_accounts.settings where
   fingerprint = encode(sha256(convert_to(proof,'UTF8')),'hex')) then
   raise insufficient_privilege;
 end if;
 if handle is null or handle !~ '^[0-9a-f]{64}$' then raise invalid_parameter_value; end if;
 if op = 'reserve' then
   delete from nk_accounts.admissions where expires <= now();
   insert into nk_accounts.admissions values(handle,now()+interval '30 seconds')
   on conflict(alias) do update set expires=excluded.expires;
   return 'true'::jsonb;
 end if;
 if op = 'limit' then
   delete from nk_accounts.attempts where expires <= now();
   delete from nk_accounts.sessions where expires <= now();
   insert into nk_accounts.attempts as a values(handle,now()+interval '10 minutes',1)
   on conflict(bucket) do update set hits=a.hits+1 returning hits into n;
   return to_jsonb(n <= 8);
 end if;
 if op = 'create' then
   insert into nk_accounts.sessions values(handle,(payload->>'id')::uuid,payload->>'box',now()+interval '15 minutes');
   return 'true'::jsonb;
 end if;
 if op = 'logout' then
   delete from nk_accounts.sessions where digest=handle returning sealed into box;
   return to_jsonb(box);
 end if;
 select subject,sealed into principal,box from nk_accounts.sessions where digest=handle and expires>now() for update;
 if not found then return null; end if;
 if op = 'open' then return to_jsonb(box); end if;
 if (payload->>'id')::uuid is distinct from principal then raise insufficient_privilege; end if;
 if op = 'add' then
   insert into nk_accounts.shelf values(principal,(payload->>'book')::integer) on conflict do nothing;
 elsif op = 'remove' then
   delete from nk_accounts.shelf where subject=principal and book=(payload->>'book')::integer;
 elsif op is distinct from 'list' then raise invalid_parameter_value;
 end if;
 return coalesce((select jsonb_agg(book order by book) from nk_accounts.shelf where subject=principal),'[]'::jsonb);
end $$;
revoke all on function public.nk_account_v1(text,text,text,jsonb) from public, authenticated;
grant execute on function public.nk_account_v1(text,text,text,jsonb) to anon;
-- This dedicated project's Auth identities must come through the account gateway.
create or replace function nk_accounts.require_reservation() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
 delete from nk_accounts.admissions where alias=encode(sha256(convert_to(new.email,'UTF8')),'hex')
   and expires>now();
 if not found then raise insufficient_privilege; end if;
 return new;
end $$;
revoke all on function nk_accounts.require_reservation() from public,anon,authenticated;
create or replace trigger nk_account_admission before insert on auth.users
 for each row execute function nk_accounts.require_reservation();
notify pgrst,'reload schema';
commit;
