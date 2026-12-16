begin;
-- One version is either a legacy document or an encrypted manifest plus immutable parts.
alter table nk_accounts.editions add column if not exists segment integer;
create unique index if not exists nk_segment_position on nk_accounts.editions(author,base,segment) where segment is not null;

create or replace function public.nk_story_v4(proof text,op text,handle text,payload jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
 uid uuid := (payload->>'id')::uuid;
 sid integer := (payload->>'story')::integer;
 req uuid := (payload->>'request')::uuid;
 expected uuid := (payload->>'base')::uuid;
 idx integer := (payload->>'segment')::integer;
 intent text := coalesce(payload->>'coverIntent','keep');
 s nk_accounts.stories;
 e nk_accounts.editions;
begin
 if not exists(select from nk_accounts.settings where fingerprint=encode(sha256(convert_to(proof,'UTF8')),'hex'))
   then raise insufficient_privilege; end if;
 if op not in ('catalog','public','publicParts') then
   if not exists(select from nk_accounts.sessions where digest=handle and expires>clock_timestamp() and subject=uid for share)
     then raise insufficient_privilege; end if;
 end if;
 if op in ('catalog','mine') then
   return coalesce((select jsonb_agg(jsonb_build_object('id',id,'title',title,'count',chapters,'visible',visible,
     'cover',thumbnail,'erasing',erasing) order by updated desc,id desc)
     from (select * from nk_accounts.stories where
       ((op='catalog' and visible and head is not null) or (op='mine' and author=uid and (head is not null or erasing is not null)))
       order by updated desc,id desc limit 64 offset (payload->>'offset')::integer) page),'[]'::jsonb);
 end if;
 if op in ('publicParts','editParts','stagedParts') then
   select * into strict s from nk_accounts.stories where id=sid and erasing is null and
     ((op='publicParts' and visible and head=expected) or (op='editParts' and author=uid and head=expected)
      or (op='stagedParts' and author=uid and exists(select from nk_accounts.editions where version=expected
          and story=sid and author=uid and request=req and segment is null)));
   return (select jsonb_agg(jsonb_build_object('id',sid,'owner',author,'chapter',s.scope,'revision',version,
     'object',object_id,'bytes',bytes,'checksum',checksum,'base',base,'request',request,'mac',mac,'segment',segment) order by segment)
     from nk_accounts.editions where story=sid and author=s.author and base=expected and checksum is not null
       and segment>=idx and segment<idx+64);
 end if;
 if op not in ('reserve','segment','sealPart') then
   if op='finish' and exists(select from nk_accounts.editions where author=uid and request=req and segment is not null)
     then raise insufficient_privilege; end if;
   return public.nk_story_v3(proof,op,handle,payload);
 end if;
 perform pg_advisory_xact_lock(97401361);
 if exists(select from nk_accounts.erased_requests where fingerprint=sha256(convert_to(uid||':'||req,'UTF8')))
   then return '"denied"'::jsonb; end if;
 if op='reserve' then
   if idx is not null then raise invalid_parameter_value; end if;
 else
   select * into s from nk_accounts.stories where id=sid and author=uid and erasing is null for update;
   if not found or idx is null or idx<0 or not exists(select from nk_accounts.editions
     where version=expected and story=sid and author=uid and segment is null and checksum is null)
     then return '"denied"'::jsonb; end if;
 end if;
 select * into e from nk_accounts.editions where author=uid and request=req for update;
 if found then
   if e.mac is distinct from payload->>'mac' or e.base is distinct from expected or e.segment is distinct from idx
     or e.bytes is distinct from (payload->>'bytes')::integer or coalesce(e.cover_intent,'keep')<>intent
     or (case when expected is null then null else e.story end) is distinct from sid then raise invalid_parameter_value; end if;
   select * into s from nk_accounts.stories where id=e.story and author=uid and erasing is null;
   if not found then return '"denied"'::jsonb; end if;
   if op='sealPart' then
     if not exists(select from storage.objects where bucket_id='nk-editions' and name=e.object_id::text)
        or (e.checksum is not null and e.checksum is distinct from payload->>'checksum') then raise invalid_parameter_value; end if;
     update nk_accounts.editions set checksum=payload->>'checksum' where version=e.version returning * into e;
   end if;
 else
   if op='sealPart' then raise invalid_parameter_value; end if;
   -- Keep the shared free-plan storage budget across both formats. Deleted objects no longer occupy space.
   if (select coalesce(sum(bytes),0) from nk_accounts.editions)+(payload->>'bytes')::int+coalesce((payload->>'projected')::bigint,0)>268435456 then return '"limit"'::jsonb; end if;
   if op='reserve' then
     if sid is null and expected is null then
       insert into nk_accounts.stories(author) values(uid) returning * into s;
     else
       select * into s from nk_accounts.stories where id=sid and author=uid and head is not null and erasing is null for update;
       if not found then return '"denied"'::jsonb; end if;
       if s.head is distinct from expected then return '"conflict"'::jsonb; end if;
     end if;
   end if;
   insert into nk_accounts.editions(author,request,story,base,mac,bytes,cover_intent,segment)
     values(uid,req,s.id,expected,payload->>'mac',(payload->>'bytes')::integer,intent,idx) returning * into e;
 end if;
 if e.checksum is null then
   update nk_accounts.editions set writing_until=clock_timestamp()+interval '2 minutes'
    where version=e.version or (idx is not null and version=expected);
 end if;
 return jsonb_build_object('id',s.id,'owner',s.author,'chapter',s.scope,'revision',e.version,
   'object',e.object_id,'bytes',e.bytes,'checksum',e.checksum,'base',e.base,'request',e.request,'mac',e.mac);
end $$;
revoke all on function public.nk_story_v4(text,text,text,jsonb) from public,authenticated;
grant execute on function public.nk_story_v4(text,text,text,jsonb) to anon;
notify pgrst,'reload schema';
commit;
