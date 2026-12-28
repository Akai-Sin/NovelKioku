begin;
-- Serialize with password reset and sign-in. Bind the operation to the exact factor.
create or replace function public.nk_lost_factor(proof text,op text,handle text,payload jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
 uid uuid:=(payload->>'id')::uuid;
 fid uuid:=(payload->>'factor')::uuid;
 k text:=payload->>'principal';
 state nk_accounts.recovery%rowtype;
 removed boolean;
begin
 if not exists(select from nk_accounts.settings where fingerprint=encode(sha256(convert_to(proof,'UTF8')),'hex'))
 or handle is null or handle !~ '^[a-f0-9]{64}$' or k is null or k !~ '^[a-f0-9]{64}$'
 or fid is null or not exists(select from nk_accounts.administrator where subject=uid)
 then raise insufficient_privilege; end if;
 perform pg_advisory_xact_lock(hashtextextended(k,0));
 select * into state from nk_accounts.recovery where principal=k for update;
 if found and (state.subject<>uid or not state.administrator) then return null; end if;
 if op='finish' then
   if state.busy is distinct from handle then return null; end if;
   removed:=not exists(select from auth.mfa_factors where id=fid and user_id=uid and status='verified');
   if removed then
     delete from nk_accounts.factor_codes where subject=uid and factor=fid;
   end if;
   if public.nk_recovery(proof,'finish',handle,payload) is distinct from 'true'::jsonb then return null; end if;
   return to_jsonb(removed);
 end if;
 if op is distinct from 'begin' or state.busy is not null
 or coalesce(state.challenge,'initial') is distinct from payload->>'stamp'
 or exists(select from auth.mfa_factors where user_id=uid and status='verified' and id<>fid)
 then return null; end if;
 if public.nk_factor_codes(proof,'consume',payload->>'verifier',payload) is distinct from 'true'::jsonb then return null; end if;
 insert into nk_accounts.recovery(principal,subject,administrator,busy,challenge)
 values(k,uid,true,handle,gen_random_uuid()::text)
 on conflict(principal) do update set busy=handle,challenge=excluded.challenge,
 ticket=null,pending_box=null,pending=null,issuer=null;
 update nk_accounts.google_links set challenge=null,expires=null where administrator and subject=uid;
 delete from nk_accounts.sessions where subject=uid;
 return 'true';
end $$;
revoke all on function public.nk_lost_factor(text,text,text,jsonb) from public,authenticated;
grant execute on function public.nk_lost_factor(text,text,text,jsonb) to anon;
notify pgrst,'reload schema';
commit;
