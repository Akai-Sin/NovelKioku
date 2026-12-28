begin;
create table if not exists nk_accounts.chapter_releases (
 story integer not null references nk_accounts.stories(id) on delete cascade,
 chapter bigint not null check(chapter between 0 and 4294967295),
 ordinal integer check(ordinal>0),
 released bigint generated always as identity,
 primary key(story,chapter)
);
create index if not exists chapter_releases_recent on nk_accounts.chapter_releases(story,released);
create table if not exists nk_accounts.chapter_seen (
 subject uuid not null references nk_accounts.personal on delete cascade,
 story integer not null references nk_accounts.stories(id) on delete cascade,
 through_release bigint not null,
 primary key(subject,story)
);
alter table nk_accounts.chapter_releases enable row level security;
alter table nk_accounts.chapter_seen enable row level security;
revoke all on nk_accounts.chapter_releases,nk_accounts.chapter_seen from public,anon,authenticated;

-- Finish and record confirmed public identities in a single transaction.
create or replace function public.nk_finish_notices(proof text,op text,handle text,payload jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare result jsonb; sid integer; ids bigint[];
begin
 if op is distinct from 'finish' then raise invalid_parameter_value; end if;
 result:=public.nk_story_v5(proof,op,handle,payload-'chapterIds');
 if jsonb_typeof(result) is distinct from 'object' then return result; end if;
 sid:=(payload->>'story')::integer;
 if not exists(select from nk_accounts.stories s where s.id=sid and s.visible
  and s.author=(payload->>'id')::uuid and s.head=(result->>'revision')::uuid and s.erasing is null)
 then return result; end if;
 ids:=array(select value::bigint from jsonb_array_elements_text(payload->'chapterIds'));
 if cardinality(ids)=0 or cardinality(ids) is distinct from (payload->>'count')::integer
 then raise invalid_parameter_value; end if;
 update nk_accounts.chapter_releases r set ordinal=null
 where story=sid and ordinal is not null and not exists(select 1 from unnest(ids) i where i=r.chapter);
 insert into nk_accounts.chapter_releases as r (story,chapter,ordinal)
 select sid,i,n from unnest(ids) with ordinality as u(i,n)
 on conflict(story,chapter) do update set ordinal=excluded.ordinal
 where r.ordinal is distinct from excluded.ordinal;
 return result;
end $$;
revoke all on function public.nk_finish_notices(text,text,text,jsonb) from public,authenticated;
grant execute on function public.nk_finish_notices(text,text,text,jsonb) to anon;

-- A new follow starts at the current publication. Unfollowing drops its cursor.
create or replace function nk_accounts.follow_favorites()
returns trigger language plpgsql set search_path='' as $$
begin
 delete from nk_accounts.chapter_seen c where c.subject=new.subject
   and not (new.content->'favorites' @> to_jsonb(c.story));
 insert into nk_accounts.chapter_seen(subject,story,through_release)
 select new.subject,s.id,coalesce((select max(released) from nk_accounts.chapter_releases where story=s.id),0)
 from jsonb_array_elements_text(new.content->'favorites') f
 join nk_accounts.stories s on s.id=f.value::integer
 where s.visible and s.head is not null and s.erasing is null
 on conflict do nothing;
 return new;
end $$;
revoke all on function nk_accounts.follow_favorites() from public,anon,authenticated;
drop trigger if exists follow_favorites on nk_accounts.personal;
create trigger follow_favorites after insert or update of content on nk_accounts.personal
 for each row execute function nk_accounts.follow_favorites();

create or replace function public.nk_personal_notices(proof text,op text,handle text,payload jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare result jsonb; uid uuid; sid integer; notices jsonb;
begin
 if op not in ('get','save','seen') then raise invalid_parameter_value; end if;
 result:=public.nk_personal_v1(proof,case when op='seen' then 'get' else op end,handle,payload);
 if result is null then return null; end if;
 if payload ? 'id' then uid:=(payload->>'id')::uuid;
 else select subject into strict uid from nk_accounts.reader_sessions where digest=handle and expires>now(); end if;
 if op='seen' then
   if result->>'reader' is distinct from payload->>'reader' then raise insufficient_privilege; end if;
   sid:=(payload->>'book')::integer;
   perform 1 from nk_accounts.personal p where p.subject=uid and p.revision=(payload->>'revision')::bigint
     and p.content->'favorites' @> to_jsonb(sid) for update;
   if found then
     perform 1 from nk_accounts.stories s where s.id=sid and s.visible and s.erasing is null
       and s.head=(payload->>'version')::uuid for share;
     if found then
       insert into nk_accounts.chapter_seen(subject,story,through_release)
       select uid,sid,coalesce(max(released),0) from nk_accounts.chapter_releases where story=sid
       on conflict(subject,story) do update set through_release=excluded.through_release;
       update nk_accounts.personal set revision=revision+1 where subject=uid;
     end if;
   end if;
   result:=public.nk_personal_v1(proof,'get',handle,payload);
 end if;
 -- Compress consecutive positions and bind them to the exact public edition.
 select coalesce(jsonb_agg(jsonb_build_object('book',q.id,'version',q.head,'count',q.total,
   'ranges',(select jsonb_agg(jsonb_build_array(lower(x),upper(x)-1) order by lower(x))
     from unnest(q.spans) x)) order by q.id),'[]'::jsonb) into notices
 from (
   select s.id,s.head,count(*) total,range_agg(int4range(r.ordinal,r.ordinal,'[]')) spans
   from jsonb_array_elements_text(result->'data'->'favorites') f
   join nk_accounts.stories s on s.id=f.value::integer
   left join nk_accounts.chapter_seen c on c.story=s.id and c.subject=uid
   join nk_accounts.chapter_releases r on r.story=s.id and r.released>coalesce(c.through_release,0)
   where s.visible and s.head is not null and s.erasing is null and r.ordinal is not null
   group by s.id,s.head
 ) q;
 return result||jsonb_build_object('notices',notices);
end $$;
revoke all on function public.nk_personal_notices(text,text,text,jsonb) from public,authenticated;
grant execute on function public.nk_personal_notices(text,text,text,jsonb) to anon;
notify pgrst,'reload schema';
commit;
