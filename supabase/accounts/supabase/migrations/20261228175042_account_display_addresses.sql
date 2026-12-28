begin;
-- Nullable for existing bindings and rollback to the previous server.
alter table nk_accounts.recovery
 add column if not exists display_box text,
 add column if not exists pending_box text;
alter table nk_accounts.google_links add column if not exists display_box text;

create or replace function public.nk_recovery(proof text, op text, handle text, payload jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
 rowdata nk_accounts.recovery;
 who uuid;
 k text:=payload->>'principal';
 address text:=payload->>'address';
 cap text:=payload->>'cap';
 admin boolean:=payload ? 'id';

begin
 if not exists(select from nk_accounts.settings where fingerprint=encode(sha256(convert_to(proof,'UTF8')),'hex'))
 or handle is null or handle !~ '^[a-f0-9]{64}$' then raise insufficient_privilege; end if;

 if op='login' then
   perform 1 from nk_accounts.readers where name=payload->>'name' for share;
   return public.nk_personal_v1(proof,'login',handle,payload);
 end if;
 if k is null or k !~ '^[a-f0-9]{64}$' then raise invalid_parameter_value; end if;
 perform pg_advisory_xact_lock(hashtextextended(k,0));
 select * into rowdata from nk_accounts.recovery where principal=k for update;
 if op='stamp' then
   if rowdata.busy is not null then return null; end if;
   return to_jsonb(coalesce(rowdata.challenge,'initial'));
 elsif op='create' then
   if rowdata.busy is not null or coalesce(rowdata.challenge,'initial') is distinct from payload->>'stamp' then return null; end if;
   return public.nk_session_v1(proof,'create',handle,payload);
 elsif op='finish' then
   if rowdata.busy is null or rowdata.busy<>handle then return null; end if;
   delete from nk_accounts.sessions where subject=rowdata.subject;
   update nk_accounts.recovery set busy=null where principal=k;
   return 'true';
 elsif op='redeem' then
   if rowdata.busy is not null or rowdata.ticket is null or rowdata.ticket<>handle or rowdata.reset_by<=clock_timestamp()
     or rowdata.verified is null then return null; end if;
   update nk_accounts.recovery set ticket=null, pending_box=null, pending=null, issuer=null, challenge=gen_random_uuid()::text,
     busy=case when administrator then handle end where principal=k;
   if rowdata.administrator then
     if not exists(select from nk_accounts.administrator where subject=rowdata.subject) then raise insufficient_privilege; end if;
     delete from nk_accounts.sessions where subject=rowdata.subject;
     return to_jsonb(rowdata.subject);
   end if;
   update nk_accounts.readers set verifier=payload->>'verifier' where id=rowdata.subject;
   delete from nk_accounts.reader_sessions where subject=rowdata.subject;
   return 'true';
 elsif op='forgot' then
   if rowdata.busy is not null or rowdata.verified is null or rowdata.verified is distinct from address then return null; end if;
 else
   if admin then
     select s.subject into who from nk_accounts.sessions s join nk_accounts.administrator a on a.subject=s.subject
      where s.digest=handle and s.subject=(payload->>'id')::uuid and s.expires>clock_timestamp() for share;
   else
     select r.id into who from nk_accounts.reader_sessions s join nk_accounts.readers r on r.id=s.subject
      where s.digest=handle and r.name=payload->>'name' and s.expires>clock_timestamp()
      and (op not in ('bind','remove') or r.verifier=payload->>'verifier') for share;
   end if;
   if who is null or (rowdata.subject is not null and (rowdata.subject<>who or rowdata.administrator<>admin))
     or rowdata.busy is not null then return null; end if;
   if op='status' then
     return jsonb_build_object('box',rowdata.display_box,'verified',rowdata.verified is not null,'pending',coalesce(rowdata.pending is not null and rowdata.confirm_by>clock_timestamp(),false));
   elsif op='remove' then
     update nk_accounts.recovery set display_box=null,pending_box=null,verified=null,pending=null,issuer=null,ticket=null,challenge=gen_random_uuid()::text where principal=k;
     return 'true';
   elsif op='confirm' then
     if rowdata.pending is null or rowdata.issuer is distinct from handle or rowdata.challenge is distinct from cap
       or rowdata.confirm_by<=clock_timestamp() then return null; end if;
     update nk_accounts.recovery set display_box=pending_box,pending_box=null,verified=pending,pending=null,ticket=null,issuer=null where principal=k;
     return 'true';
   elsif op<>'bind' then raise invalid_parameter_value;
   end if;
 end if;
 if address is null or address !~ '^[a-f0-9]{64}$' or cap is null or cap !~ '^[a-f0-9]{64}$' then raise invalid_parameter_value; end if;
 -- No retries or refunds on ambiguous delivery. Reserve before contacting the sender.
 perform pg_advisory_xact_lock(7134142);
 delete from nk_accounts.mail_budget where reserved<=clock_timestamp()-interval '31 days';
 if (select count(*) from nk_accounts.mail_budget)>=(2200)
 or (select count(*) from nk_accounts.mail_budget where reserved>clock_timestamp()-interval '24 hours')>=80
 or (select count(*) from nk_accounts.mail_budget b where b.address=payload->>'address' and reserved>clock_timestamp()-interval '1 hour')>=4
 then return null; end if;
 insert into nk_accounts.mail_budget(address) values(address);
 if op='forgot' then
   update nk_accounts.recovery set ticket=cap,reset_by=clock_timestamp()+interval '15 minutes' where principal=k;
 else
   insert into nk_accounts.recovery(principal,subject,administrator,pending,pending_box,challenge,issuer,confirm_by)
   values(k,who,admin,address,payload->>'box',cap,handle,clock_timestamp()+interval '10 minutes')
   on conflict(principal) do update set pending=excluded.pending,pending_box=excluded.pending_box,challenge=excluded.challenge,issuer=excluded.issuer,confirm_by=excluded.confirm_by;
 end if;
 return 'true';
end $$;
revoke all on function public.nk_recovery(text,text,text,jsonb) from public,authenticated;
grant execute on function public.nk_recovery(text,text,text,jsonb) to anon;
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
   return to_jsonb(not exists(select from nk_accounts.google_links where subject=uid));
 elsif op='link' then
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
