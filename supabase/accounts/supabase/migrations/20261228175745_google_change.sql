begin;
-- Reject stale callbacks after an unlink or concurrent change.
alter table nk_accounts.google_links add column if not exists binding_id uuid not null default gen_random_uuid();

create or replace function public.nk_google_link(proof text,op text,handle text,payload jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
 uid uuid;
 admin boolean:=payload ? 'id';
 g nk_accounts.google_links;
begin
 if not exists(select from nk_accounts.settings where fingerprint=encode(sha256(convert_to(proof,'UTF8')),'hex'))
 or handle is null or handle !~ '^[a-f0-9]{64}$' then raise insufficient_privilege; end if;
 if op='login' then
   select * into g from nk_accounts.google_links where identity_key=payload->>'identity' for update;
   if not found then return null; end if;
   if payload ? 'box' then
     update nk_accounts.google_links set display_box=payload->>'box' where subject=g.subject;
   end if;
   if not g.administrator then
     delete from nk_accounts.reader_sessions where expires<=now();
     insert into nk_accounts.reader_sessions values(handle,g.subject,now()+interval '400 days');
     return '"reader"';
   end if;
   if not exists(select from nk_accounts.administrator where subject=g.subject) then return null; end if;
   if exists(select from auth.mfa_factors where user_id=g.subject and status='verified') then
     update nk_accounts.google_links set challenge=payload->>'challenge',expires=clock_timestamp()+interval '3 minutes'
     where subject=g.subject;
     return '"factor"';
   end if;
   return to_jsonb(g.subject);
 elsif op='factor' then
   update nk_accounts.google_links l set challenge=null,expires=null where l.administrator and l.challenge=handle
     and l.expires>clock_timestamp() and exists(select from nk_accounts.administrator a where a.subject=l.subject)
     returning l.subject into uid;
   if uid is null then return null; end if;
   return (select jsonb_build_object('id',subject,'identity',identity_key) from nk_accounts.google_links where subject=uid);
 elsif op='create' then
   perform 1 from nk_accounts.google_links where subject=(payload->>'id')::uuid and administrator
     and identity_key=payload->>'identity' for share;
   if not found then return null; end if;
   return public.nk_recovery(proof,'create',handle,payload);
 end if;
 if admin then
   select s.subject into uid from nk_accounts.sessions s join nk_accounts.administrator a on a.subject=s.subject
     where s.digest=handle and s.subject=(payload->>'id')::uuid and s.expires>clock_timestamp() for share;
 else
   select r.id into uid from nk_accounts.reader_sessions s join nk_accounts.readers r on r.id=s.subject
     where s.digest=handle and s.expires>clock_timestamp() and r.name=payload->>'name'
     and (op not in ('authorize','unlink') or r.verifier=payload->>'verifier') for share;
 end if;
 if uid is null then return null; end if;
 if op='status' then
   select * into g from nk_accounts.google_links where subject=uid and administrator=admin;
   return jsonb_build_object('linked',found,'box',g.display_box,'identity',g.identity_key);
 elsif op='authorize' then
   select * into g from nk_accounts.google_links where subject=uid and administrator=admin;
   if found then return to_jsonb(g.binding_id); end if;
   return 'true';
 elsif op='link' then
   if payload ? 'binding' then
     begin
       update nk_accounts.google_links set identity_key=payload->>'identity',display_box=payload->>'box',
         binding_id=gen_random_uuid(),challenge=null,expires=null
         where subject=uid and administrator=admin and binding_id=(payload->>'binding')::uuid;
       return to_jsonb(found);
     exception when unique_violation then return 'false';
     end;
   end if;
   insert into nk_accounts.google_links(subject,administrator,identity_key,display_box) values(uid,admin,payload->>'identity',payload->>'box') on conflict do nothing;
   return to_jsonb(found);
 elsif op='unlink' then
   delete from nk_accounts.google_links where subject=uid and administrator=admin;
   return to_jsonb(found);
 end if;
 raise invalid_parameter_value;
end $$;
revoke all on function public.nk_google_link(text,text,text,jsonb) from public,authenticated;
grant execute on function public.nk_google_link(text,text,text,jsonb) to anon;
notify pgrst,'reload schema';
commit;
