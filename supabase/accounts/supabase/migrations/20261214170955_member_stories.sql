-- Separate member catalog. Never expose historical archive tables or body text.
begin;
create table if not exists nk_accounts.stories(
 id integer generated always as identity (start with 10001) primary key,
 author uuid not null references auth.users(id),
 scope uuid not null default gen_random_uuid() unique,
 head uuid, title text, chapters integer, visible boolean not null default false,
 updated timestamptz not null default now()
);
create table if not exists nk_accounts.editions(
 author uuid not null, request uuid not null, story integer not null references nk_accounts.stories(id),
 base uuid, version uuid not null default gen_random_uuid() unique,
 object_id uuid not null default gen_random_uuid() unique,
 mac text not null check(length(mac)=64), bytes integer not null check(bytes between 83 and 262226),
 checksum text, created timestamptz not null default now(), primary key(author,request)
);
create table if not exists nk_accounts.story_meter(month date primary key, reads integer not null);
alter table nk_accounts.story_meter enable row level security;
revoke all on nk_accounts.story_meter from public,anon,authenticated;
alter table nk_accounts.stories enable row level security;
alter table nk_accounts.editions enable row level security;
revoke all on nk_accounts.stories,nk_accounts.editions from public,anon,authenticated;
alter table nk_accounts.shelf drop constraint if exists shelf_book_check;
alter table nk_accounts.shelf add constraint shelf_book_check check(book between 1001 and 1006 or book>=10001);

insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('nk-editions','nk-editions',false,262226,array['application/octet-stream'])
on conflict(id) do nothing;
do $$ begin
 if not exists(select from storage.buckets where id='nk-editions' and not public and file_size_limit=262226) then raise invalid_parameter_value; end if;
end $$;
create or replace function nk_accounts.can_store(path text,writing boolean)
returns boolean language sql stable security definer set search_path='' as $$
 select exists(select from nk_accounts.editions e where author=auth.uid() and path=e.object_id::text and (not writing or checksum is null))
$$;
revoke all on function nk_accounts.can_store(text,boolean) from public,anon;
grant execute on function nk_accounts.can_store(text,boolean) to authenticated;
drop policy if exists nk_edition_insert on storage.objects;
drop policy if exists nk_edition_read on storage.objects;
create policy nk_edition_insert on storage.objects for insert to authenticated
 with check(bucket_id='nk-editions' and nk_accounts.can_store(name,true));
create policy nk_edition_read on storage.objects for select to authenticated
 using(bucket_id='nk-editions' and nk_accounts.can_store(name,false));

create or replace function public.nk_story_v1(proof text,op text,handle text,payload jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
 uid uuid;
 sid integer:=(payload->>'story')::integer;
 req uuid:=(payload->>'request')::uuid;
 expected uuid:=(payload->>'base')::uuid;
 s nk_accounts.stories;
 e nk_accounts.editions;
begin
 if not exists(select from nk_accounts.settings where fingerprint=encode(sha256(convert_to(proof,'UTF8')),'hex')) then raise insufficient_privilege; end if;
 if op not in ('catalog','public') then
   select subject into uid from nk_accounts.sessions where digest=handle and expires>clock_timestamp() for share;
   if uid is null or uid is distinct from (payload->>'id')::uuid then raise insufficient_privilege; end if;
 end if;
 if op in ('catalog','mine') then
   return coalesce((select jsonb_agg(jsonb_build_object('id',id,'title',title,'count',chapters,'visible',visible)
     order by updated desc,id desc) from nk_accounts.stories where head is not null and
     ((op='catalog' and visible) or (op='mine' and author=uid))),'[]'::jsonb);
 end if;
 if op='reserve' then
   -- Serialize bounded quota checks and replay, never object I/O.
   perform pg_advisory_xact_lock(97401361);
   select * into e from nk_accounts.editions where author=uid and request=req;
   if found then
     if e.mac is distinct from payload->>'mac' or e.base is distinct from expected or e.bytes is distinct from (payload->>'bytes')::integer
       or (case when expected is null then null else e.story end) is distinct from sid then raise invalid_parameter_value; end if;
     select * into strict s from nk_accounts.stories where id=e.story and author=uid;
   else
     if (select count(*)>=4000 or coalesce(sum(bytes),0)+(payload->>'bytes')::integer>268435456 from nk_accounts.editions)
       or (select count(*)>=60 from nk_accounts.editions where author=uid and created>now()-interval '1 day') then return '"limit"'::jsonb; end if;
     if sid is null and expected is null then
       if (select count(*)>=120 from nk_accounts.stories) or (select count(*)>=20 from nk_accounts.stories where author=uid) then return '"limit"'::jsonb; end if;
       insert into nk_accounts.stories(author) values(uid) returning * into s;
     else
       select * into s from nk_accounts.stories where id=sid and author=uid and head is not null for update;
       if not found then return '"denied"'::jsonb; end if;
       if s.head is distinct from expected then return '"conflict"'::jsonb; end if;
     end if;
     insert into nk_accounts.editions(author,request,story,base,mac,bytes)
       values(uid,req,s.id,expected,payload->>'mac',(payload->>'bytes')::integer) returning * into e;
   end if;
 elsif op='finish' then
   select * into strict s from nk_accounts.stories where id=sid and author=uid for update;
   select * into strict e from nk_accounts.editions where author=uid and request=req and story=sid for update;
   if e.mac is distinct from payload->>'mac' then raise invalid_parameter_value; end if;
   if e.checksum is null then
     if s.head is distinct from e.base then return '"conflict"'::jsonb; end if;
     if not exists(select from storage.objects where bucket_id='nk-editions' and name=e.object_id::text)
       or coalesce(length(payload->>'checksum'),0)<>64 then raise invalid_parameter_value; end if;
     update nk_accounts.editions set checksum=payload->>'checksum' where version=e.version returning * into e;
     update nk_accounts.stories set title=payload->>'title',chapters=(payload->>'count')::integer,
       head=e.version,updated=clock_timestamp(),visible=(payload->>'visible')::boolean where id=sid returning * into s;
   end if;
 elsif op in ('public','edit') then
   select * into s from nk_accounts.stories where id=sid and head is not null and
     ((op='public' and visible) or (op='edit' and author=uid));
   if not found then return null; end if;
   insert into nk_accounts.story_meter as m values(date_trunc('month',now() at time zone 'UTC')::date,1)
    on conflict(month) do update set reads=m.reads+1 where m.reads<500000;
   if not found then raise program_limit_exceeded; end if;
   select * into strict e from nk_accounts.editions where version=s.head and author=s.author and story=s.id and checksum is not null;
 elsif op='save' then
   if not exists(select from nk_accounts.stories where id=sid and visible) then raise insufficient_privilege; end if;
   insert into nk_accounts.shelf values(uid,sid) on conflict do nothing;
   return 'true'::jsonb;
 else raise invalid_parameter_value;
 end if;
 return jsonb_build_object('id',s.id,'owner',s.author,'chapter',s.scope,'revision',e.version,
   'object',e.object_id,'bytes',e.bytes,'checksum',e.checksum,'base',e.base,'request',e.request,'mac',e.mac);
end $$;
revoke all on function public.nk_story_v1(text,text,text,jsonb) from public,authenticated;
grant execute on function public.nk_story_v1(text,text,text,jsonb) to anon;
notify pgrst,'reload schema';
commit;
