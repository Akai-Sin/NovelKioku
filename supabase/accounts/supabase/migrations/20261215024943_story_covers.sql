begin;
-- Current artwork belongs to the story metadata. Originals never enter storage.
alter table nk_accounts.stories
  add column if not exists cover text check (octet_length(cover)<=64000 and cover like 'data:image/webp;base64,UklGR%'),
  add column if not exists thumbnail text check (octet_length(thumbnail)<=9600 and thumbnail like 'data:image/webp;base64,UklGR%');
alter table nk_accounts.editions add column if not exists cover_intent text;

create or replace function public.nk_story_v2(proof text,op text,handle text,payload jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  result jsonb;
  intent text;
  rev uuid;
begin
  -- Retain the original gateway's session, visibility, quota and version checks.
  result := public.nk_story_v1(proof,op,handle,payload);
  if op in ('catalog','mine') then
    return coalesce((select jsonb_agg(item || jsonb_build_object('cover',s.thumbnail) order by pos)
      from jsonb_array_elements(result) with ordinality as entries(item,pos)
      join nk_accounts.stories s on s.id=(item->>'id')::integer
      where (op='catalog' and s.visible) or (op='mine' and s.author=(payload->>'id')::uuid)), '[]'::jsonb);
  end if;
  if result is null or jsonb_typeof(result)<>'object' then return result; end if;
  rev := (result->>'revision')::uuid;
  if op in ('edit','public') then
    return (select result || jsonb_build_object('cover',s.cover) from nk_accounts.stories s
      where s.id=(result->>'id')::integer and s.head=rev and (op='edit' or s.visible));
  end if;
  if op in ('reserve','finish') then
    intent := coalesce(payload->>'coverIntent','keep');
    if intent not in ('keep','remove') and intent !~ '^[0-9a-f]{64}$' then raise invalid_parameter_value; end if;
    if op='reserve' then
      update nk_accounts.editions set cover_intent=intent where version=rev and cover_intent is null and checksum is null;
    end if;
    if not exists(select from nk_accounts.editions where version=rev and coalesce(cover_intent,'keep')=intent)
      then raise invalid_parameter_value; end if;
    if op='finish' and intent<>'keep' then
      if intent='remove' then
        update nk_accounts.stories set cover=null, thumbnail=null where head=rev;
      else
        if payload->>'cover' is null or payload->>'thumbnail' is null then raise invalid_parameter_value; end if;
        update nk_accounts.stories set cover=payload->>'cover', thumbnail=payload->>'thumbnail' where head=rev;
      end if;
    end if;
  end if;
  return result;
end $$;
revoke all on function public.nk_story_v2(text,text,text,jsonb) from public,authenticated;
grant execute on function public.nk_story_v2(text,text,text,jsonb) to anon;
notify pgrst,'reload schema';
commit;
