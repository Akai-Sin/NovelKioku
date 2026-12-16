begin;
-- Only the metadata of the current authorized head may enter search results.
alter table nk_accounts.editions add column if not exists discovery jsonb
  check (jsonb_typeof(discovery)='object' and octet_length(discovery::text)<=4096);

create or replace function public.nk_story_v5(proof text,op text,handle text,payload jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  result jsonb;
begin
  result := public.nk_story_v4(proof,op,handle,payload);
  if op in ('catalog','mine') then
    return coalesce((select jsonb_agg(item || jsonb_build_object('discovery',e.discovery) order by pos)
      from jsonb_array_elements(result) with ordinality as entries(item,pos)
      join nk_accounts.stories s on s.id=(item->>'id')::integer
      left join nk_accounts.editions e on e.story=s.id and e.version=s.head and e.author=s.author
      where (op='catalog' and s.visible and s.head is not null)
         or (op='mine' and s.author=(payload->>'id')::uuid)), '[]'::jsonb);
  end if;
  if op='finish' and jsonb_typeof(result)='object' and payload ? 'discovery' then
    update nk_accounts.editions set discovery=payload->'discovery'
      where version=(result->>'revision')::uuid and author=(payload->>'id')::uuid
        and request=(payload->>'request')::uuid and story=(payload->>'story')::integer
        and segment is null and checksum is not null and discovery is null;
    if not exists(select from nk_accounts.editions where version=(result->>'revision')::uuid
      and discovery=payload->'discovery') then raise invalid_parameter_value; end if;
  end if;
  return result;
end $$;
revoke all on function public.nk_story_v5(text,text,text,jsonb) from public,authenticated;
grant execute on function public.nk_story_v5(text,text,text,jsonb) to anon;
notify pgrst,'reload schema';
commit;
