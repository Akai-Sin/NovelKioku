-- Preserve the existing account and story gateways. Only new sessions can renew.
begin;
alter table nk_accounts.sessions
 add column if not exists renewable boolean not null default false,
 add column if not exists renewing_until timestamptz,
 add column if not exists renewal_id uuid;

create or replace function public.nk_session_v1(proof text, op text, handle text, payload jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
 result jsonb;
 current_session nk_accounts.sessions;
begin
 if not exists(select from nk_accounts.settings where fingerprint=encode(sha256(convert_to(proof,'UTF8')),'hex'))
   or handle is null or handle !~ '^[0-9a-f]{64}$' then raise insufficient_privilege; end if;

 if op in ('create','list') then
   result := public.nk_account_v1(proof,op,handle,payload);
   if result is not null then
     update nk_accounts.sessions set expires=clock_timestamp()+interval '400 days', renewable=true
       where digest=handle and subject=(payload->>'id')::uuid and expires>clock_timestamp()
       and (renewable or op='create');
   end if;
   return result;
 end if;

 select * into current_session from nk_accounts.sessions where digest=handle and renewable
   and expires>clock_timestamp() and subject=(payload->>'id')::uuid for update;
 if not found then return null; end if;
 if op='claim' then
   if current_session.sealed is distinct from payload->>'previous' then return '"changed"'::jsonb; end if;
   if current_session.renewing_until>clock_timestamp() then return '"busy"'::jsonb; end if;
   update nk_accounts.sessions set renewal_id=(payload->>'claim')::uuid,
     renewing_until=clock_timestamp()+interval '20 seconds' where digest=handle;
   return 'true'::jsonb;
 end if;
 if current_session.renewal_id is null or current_session.renewal_id is distinct from (payload->>'claim')::uuid
   or current_session.renewing_until<=clock_timestamp() then return null; end if;
 if op='rotate' then
   update nk_accounts.sessions set sealed=payload->>'box',renewal_id=null,renewing_until=null where digest=handle;
 elsif op='release' then
   update nk_accounts.sessions set renewal_id=null,renewing_until=null where digest=handle;
 elsif op='revoke' then
   delete from nk_accounts.sessions where digest=handle;
 else raise invalid_parameter_value;
 end if;
 return 'true'::jsonb;
end $$;
revoke all on function public.nk_session_v1(text,text,text,jsonb) from public,authenticated;
grant execute on function public.nk_session_v1(text,text,text,jsonb) to anon;
notify pgrst,'reload schema';
commit;
