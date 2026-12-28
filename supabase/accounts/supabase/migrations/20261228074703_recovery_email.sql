begin;
create table if not exists nk_accounts.recovery (
 principal text primary key, subject uuid not null, administrator boolean not null,
 verified text, pending text, challenge text, confirm_by timestamptz, issuer text,
 ticket text unique, reset_by timestamptz, busy text
);
alter table nk_accounts.recovery enable row level security;
revoke all on nk_accounts.recovery from public,anon,authenticated;

create table if not exists nk_accounts.mail_budget (
 address text not null, reserved timestamptz not null default clock_timestamp()
);
alter table nk_accounts.mail_budget enable row level security;
revoke all on nk_accounts.mail_budget from public,anon,authenticated;

-- Serialize authentication against credential changes without holding a lock across HTTP.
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
   update nk_accounts.recovery set ticket=null, pending=null, issuer=null, challenge=gen_random_uuid()::text,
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
     return jsonb_build_object('verified',rowdata.verified is not null,'pending',coalesce(rowdata.pending is not null and rowdata.confirm_by>clock_timestamp(),false));
   elsif op='remove' then
     update nk_accounts.recovery set verified=null,pending=null,issuer=null,ticket=null,challenge=gen_random_uuid()::text where principal=k;
     return 'true';
   elsif op='confirm' then
     if rowdata.pending is null or rowdata.issuer is distinct from handle or rowdata.challenge is distinct from cap
       or rowdata.confirm_by<=clock_timestamp() then return null; end if;
     update nk_accounts.recovery set verified=pending,pending=null,ticket=null,issuer=null where principal=k;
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
   insert into nk_accounts.recovery(principal,subject,administrator,pending,challenge,issuer,confirm_by)
   values(k,who,admin,address,cap,handle,clock_timestamp()+interval '10 minutes')
   on conflict(principal) do update set pending=excluded.pending,challenge=excluded.challenge,issuer=excluded.issuer,confirm_by=excluded.confirm_by;
 end if;
 return 'true';
end $$;
revoke all on function public.nk_recovery(text,text,text,jsonb) from public,authenticated;
grant execute on function public.nk_recovery(text,text,text,jsonb) to anon;
notify pgrst,'reload schema';
commit;
