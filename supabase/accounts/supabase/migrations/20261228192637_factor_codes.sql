begin;
create table if not exists nk_accounts.factor_codes (
 subject uuid not null, factor uuid not null,
 verifier text primary key check (verifier ~ '^[a-f0-9]{64}$')
);
alter table nk_accounts.factor_codes enable row level security;
revoke all on nk_accounts.factor_codes from public,anon,authenticated;

create or replace function public.nk_factor_codes(proof text,op text,handle text,payload jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
 uid uuid:=(payload->>'id')::uuid;
 fid uuid:=(payload->>'factor')::uuid;
begin
 if not exists(select from nk_accounts.settings where fingerprint=encode(sha256(convert_to(proof,'UTF8')),'hex'))
 or handle is null or handle !~ '^[a-f0-9]{64}$' or uid is null or fid is null
 then raise insufficient_privilege; end if;
 perform pg_advisory_xact_lock(hashtextextended(uid::text,3));
 if not exists(select from nk_accounts.administrator where subject=uid)
 or not exists(select from auth.mfa_factors where user_id=uid and id=fid and status='verified' and factor_type='totp')
 then return null; end if;
 if op='consume' then
   delete from nk_accounts.factor_codes where subject=uid and factor=fid and verifier=handle;
   return to_jsonb(found);
 end if;
 perform 1 from nk_accounts.sessions where subject=uid and digest=handle and expires>clock_timestamp() for update;
 if not found then return null; end if;
 if op='count' then
   return (select to_jsonb(count(*)) from nk_accounts.factor_codes where subject=uid and factor=fid);
 elsif op='issue' then
   if jsonb_array_length(payload->'hashes') is distinct from 8 then return null; end if;
   delete from nk_accounts.factor_codes where subject=uid;
   insert into nk_accounts.factor_codes(subject,factor,verifier)
    select uid,fid,value from jsonb_array_elements_text(payload->'hashes');
   return 'true';
 elsif op='clear' then
   delete from nk_accounts.factor_codes where subject=uid;
   return 'true';
 end if;
 return null;
end $$;
revoke all on function public.nk_factor_codes(text,text,text,jsonb) from public,authenticated;
grant execute on function public.nk_factor_codes(text,text,text,jsonb) to anon;
notify pgrst,'reload schema';
commit;
