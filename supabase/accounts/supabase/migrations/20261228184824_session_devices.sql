begin;
-- Random public selectors are independent of authentication digests.
alter table nk_accounts.sessions
 add column if not exists device_id uuid not null default gen_random_uuid(),
 add column if not exists device_label text,
 add column if not exists last_seen timestamptz;
alter table nk_accounts.reader_sessions
 add column if not exists device_id uuid not null default gen_random_uuid(),
 add column if not exists device_label text,
 add column if not exists last_seen timestamptz;
create unique index if not exists admin_device_ids on nk_accounts.sessions(device_id);
create unique index if not exists reader_device_ids on nk_accounts.reader_sessions(device_id);

create or replace function public.nk_devices(proof text,op text,handle text,payload jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
 is_reader boolean := (payload->>'reader')::boolean;
 uid uuid;
 here uuid;
 target uuid := (payload->>'target')::uuid;
 label text := payload->>'label';
begin
 if not exists(select from nk_accounts.settings where fingerprint=encode(sha256(convert_to(proof,'UTF8')),'hex'))
 or handle is null or handle !~ '^[a-f0-9]{64}$' or is_reader is null or op is null
 or op not in ('touch','list','revoke','others') or label is null or length(label) not between 1 and 48
 then raise insufficient_privilege; end if;

 if is_reader then
   select s.subject,s.device_id into uid,here from nk_accounts.reader_sessions s
     join nk_accounts.readers r on r.id=s.subject where s.digest=handle and s.expires>clock_timestamp()
     and (op='touch' or r.name=payload->>'name');
 else
   select s.subject,s.device_id into uid,here from nk_accounts.sessions s
     join nk_accounts.administrator a on a.subject=s.subject where s.digest=handle and s.expires>clock_timestamp()
     and (op='touch' or s.subject=(payload->>'id')::uuid);
 end if;
 if uid is null then return null; end if;
 if op<>'touch' then
   perform pg_advisory_xact_lock(hashtextextended(uid::text,2));
   if is_reader then
     perform 1 from nk_accounts.reader_sessions where digest=handle and device_id=here and expires>clock_timestamp() for update;
   else
     perform 1 from nk_accounts.sessions where digest=handle and device_id=here and expires>clock_timestamp() for update;
   end if;
   if not found then return null; end if;
 end if;
 if op in ('revoke','others') then
   if here is distinct from (payload->>'current')::uuid or target=here
     or (op='revoke')<>(target is not null) then return null; end if;
   if is_reader then
     delete from nk_accounts.reader_sessions where subject=uid and device_id<>here
       and (op='others' or device_id=target);
   else
     delete from nk_accounts.sessions where subject=uid and device_id<>here
       and (op='others' or device_id=target);
   end if;
   if not found and op='revoke' then return null; end if;
 end if;
 if is_reader then
   update nk_accounts.reader_sessions set device_label=label,last_seen=clock_timestamp()
     where digest=handle and (last_seen is null or last_seen<now()-interval '5 minutes' or device_label is distinct from label);
 else
   update nk_accounts.sessions set device_label=label,last_seen=clock_timestamp()
     where digest=handle and (last_seen is null or last_seen<now()-interval '5 minutes' or device_label is distinct from label);
 end if;
 if op='touch' then return 'true'; end if;
 return (select jsonb_agg(jsonb_build_object('id',device_id,'current',device_id=here,
    'label',coalesce(device_label,'Không rõ'),'seen',floor(extract(epoch from last_seen)*1000)::bigint)
    order by (device_id=here) desc,last_seen desc nulls last,device_id)
   from (
     select device_id,device_label,last_seen from nk_accounts.sessions
       where not is_reader and subject=uid and expires>clock_timestamp()
     union all
     select device_id,device_label,last_seen from nk_accounts.reader_sessions
       where is_reader and subject=uid and expires>clock_timestamp()
   ) active_devices);
end $$;
revoke all on function public.nk_devices(text,text,text,jsonb) from public,authenticated;
grant execute on function public.nk_devices(text,text,text,jsonb) to anon;
notify pgrst,'reload schema';
commit;
