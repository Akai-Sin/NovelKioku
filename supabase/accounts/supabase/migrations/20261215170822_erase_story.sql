begin;
alter table nk_accounts.stories add column if not exists erasing uuid;
alter table nk_accounts.editions add column if not exists writing_until timestamptz;

-- Only opaque replay guards and quota counters survive a completed erasure.
create table if not exists nk_accounts.erased_requests(
  fingerprint bytea primary key, created timestamptz not null, first_edition boolean not null, owner_hash bytea, reserved integer
);
alter table nk_accounts.erased_requests enable row level security;
revoke all on nk_accounts.erased_requests from public,anon,authenticated;

create or replace function nk_accounts.can_remove_edition(path text)
returns boolean language sql stable security definer set search_path='' as $$
 select exists(select from nk_accounts.editions e join nk_accounts.stories s on s.id=e.story
   where e.author=auth.uid() and s.author=e.author and s.erasing is not null and path=e.object_id::text)
$$;
revoke all on function nk_accounts.can_remove_edition(text) from public,anon;
grant execute on function nk_accounts.can_remove_edition(text) to authenticated;
drop policy if exists nk_edition_erase on storage.objects;
create policy nk_edition_erase on storage.objects for delete to authenticated
 using(bucket_id='nk-editions' and nk_accounts.can_remove_edition(name));

create or replace function public.nk_story_v3(proof text,op text,handle text,payload jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
 result jsonb;
 uid uuid := (payload->>'id')::uuid;
 sid integer := (payload->>'story')::integer;
 expected uuid := (payload->>'base')::uuid;
 item nk_accounts.stories;
 receipt bytea;
begin
 if not exists(select from nk_accounts.settings where fingerprint=encode(sha256(convert_to(proof,'UTF8')),'hex'))
   then raise insufficient_privilege; end if;
 if op in ('erase','ack','reserve','finish','save') then
   perform pg_advisory_xact_lock(97401361);
 end if;
 if op in ('erase','ack') then
   if expected is null or sid is null or not exists(
     select from nk_accounts.sessions t join nk_accounts.administrator a on a.subject=t.subject
     where t.digest=handle and t.subject=uid and t.expires>clock_timestamp() for share of t)
     then raise insufficient_privilege; end if;
   receipt := sha256(convert_to('done:'||uid||':'||sid||':'||expected,'UTF8'));
   select * into item from nk_accounts.stories where id=sid and author=uid for update;
   if not found then
     if exists(select from nk_accounts.erased_requests where fingerprint=receipt) then return '"done"'::jsonb; end if;
     return '"denied"'::jsonb;
   end if;
   if coalesce(item.erasing,item.head) is distinct from expected then return '"conflict"'::jsonb; end if;
   if item.erasing is null then
     if op<>'erase' then raise insufficient_privilege; end if;
     if exists(select from nk_accounts.editions where story=sid and checksum is null and
       coalesce(writing_until,created+interval '2 minutes')>clock_timestamp()) then return '"busy"'::jsonb; end if;
     update nk_accounts.stories set visible=false,head=null,erasing=expected,cover=null,thumbnail=null where id=sid;
     delete from nk_accounts.shelf where book=sid;
   end if;
   if op='ack' then
     if exists(select from storage.objects where bucket_id='nk-editions' and name in
       (select jsonb_array_elements_text(payload->'removed'))) then raise invalid_parameter_value; end if;
     with cleared as (
       delete from nk_accounts.editions where story=sid and author=uid and object_id::text in
        (select jsonb_array_elements_text(payload->'removed')) returning request,created,base,bytes
     ) insert into nk_accounts.erased_requests
       select sha256(convert_to(uid||':'||request,'UTF8')),created,base is null,sha256(convert_to(uid::text,'UTF8')),bytes from cleared;
   end if;
   select jsonb_agg(object_id order by object_id) into result from
     (select object_id from nk_accounts.editions where story=sid and author=uid order by object_id limit 4) batch;
   if result is not null then return result; end if;
   delete from nk_accounts.stories where id=sid and author=uid and erasing=expected;
   insert into nk_accounts.erased_requests values(receipt,clock_timestamp(),false,null,null);
   return '"done"'::jsonb;
 end if;
 if op='reserve' then
   if not exists(select from nk_accounts.editions where author=uid and request=(payload->>'request')::uuid) then
     if (select count(*) from nk_accounts.editions)+(select count(reserved) from nk_accounts.erased_requests)>=4000
       or (select coalesce(sum(bytes),0) from nk_accounts.editions)+(select coalesce(sum(reserved),0) from nk_accounts.erased_requests)+(payload->>'bytes')::int>268435456
       or (select count(*) from nk_accounts.editions where author=uid and created>now()-interval '1 day')+
          (select count(*) from nk_accounts.erased_requests where owner_hash=sha256(convert_to(uid::text,'UTF8')) and created>now()-interval '1 day')>=60
       or (sid is null and (
          (select count(*) from nk_accounts.stories)+(select count(*) from nk_accounts.erased_requests where first_edition)>=120
          or (select count(*) from nk_accounts.stories where author=uid)+(select count(*) from nk_accounts.erased_requests where first_edition and owner_hash=sha256(convert_to(uid::text,'UTF8')))>=20
       )) then return '"limit"'::jsonb; end if;
   end if;
   if exists(select from nk_accounts.erased_requests where fingerprint=sha256(convert_to(uid||':'||(payload->>'request')::uuid,'UTF8')))
    or exists(select from nk_accounts.editions e join nk_accounts.stories s on s.id=e.story
     where e.author=uid and e.request=(payload->>'request')::uuid and s.erasing is not null)
    then return '"denied"'::jsonb; end if;
 end if;
 result := public.nk_story_v2(proof,op,handle,payload);
 if op='reserve' and jsonb_typeof(result)='object' then
   update nk_accounts.editions set writing_until=clock_timestamp()+interval '2 minutes'
     where version=(result->>'revision')::uuid and checksum is null;
 elsif op='mine' then
   result := result || coalesce((select jsonb_agg(jsonb_build_object('id',id,'title',title,'count',chapters,
     'visible',false,'erasing',erasing)) from nk_accounts.stories where author=uid and erasing is not null),'[]'::jsonb);
 end if;
 return result;
end $$;
revoke all on function public.nk_story_v3(text,text,text,jsonb) from public,authenticated;
grant execute on function public.nk_story_v3(text,text,text,jsonb) to anon;
notify pgrst,'reload schema';
commit;
