begin;
-- Unknown legacy publication history sorts behind verified releases. Only
-- items without a head or with a single private first revision are known drafts.
alter table nk_accounts.stories add column if not exists first_published_at timestamptz default '-infinity';
alter table nk_accounts.stories alter column first_published_at drop default;
update nk_accounts.stories s set first_published_at=null
where first_published_at='-infinity' and not visible and erasing is null
  and (head is null or exists(select from nk_accounts.editions e
    where e.story=s.id and e.version=s.head and e.base is null));

create or replace function nk_accounts.remember_publication()
returns trigger language plpgsql set search_path='' as $$
begin
  if tg_op='UPDATE' then
    new.first_published_at := old.first_published_at;
  end if;
  if new.visible and new.head is not null and new.first_published_at is null then
    new.first_published_at := clock_timestamp();
  end if;
  return new;
end $$;
revoke all on function nk_accounts.remember_publication() from public,anon,authenticated;
drop trigger if exists remember_publication on nk_accounts.stories;
create trigger remember_publication before insert or update on nk_accounts.stories
  for each row execute function nk_accounts.remember_publication();

-- Keep existing proof checks, pagination, catalog order and metadata projection.
create or replace function public.nk_public_catalog(proof text, payload jsonb)
returns jsonb language sql security definer set search_path='' as $$
  select coalesce(jsonb_agg(item || jsonb_build_object('firstPublished',
    case when isfinite(s.first_published_at)
      then floor(extract(epoch from s.first_published_at)*1000)::bigint end)
    order by pos),'[]'::jsonb)
  from jsonb_array_elements(public.nk_story_v5(proof,'catalog','',payload))
    with ordinality as entries(item,pos)
  join nk_accounts.stories s on s.id=(item->>'id')::integer
  where s.visible and s.head is not null and s.erasing is null
$$;
revoke all on function public.nk_public_catalog(text,jsonb) from public,authenticated;
grant execute on function public.nk_public_catalog(text,jsonb) to anon;
notify pgrst,'reload schema';
commit;
