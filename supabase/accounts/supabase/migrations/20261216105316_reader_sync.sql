begin;
-- Book zero stores the size. Sample IDs have no entry in the published catalog.
create table if not exists nk_accounts.reader_sync (
  subject uuid not null references nk_accounts.administrator(subject) on delete cascade,
  book integer not null,
  story integer references nk_accounts.stories(id) on delete cascade,
  revision bigint not null check (revision > 0),
  value jsonb not null check (octet_length(value::text) <= 512),
  primary key (subject,book),
  check ((book >= 10001 and story is not null and story = book)
      or ((book = 0 or book between 1001 and 1006) and story is null))
);
alter table nk_accounts.reader_sync enable row level security;
revoke all on nk_accounts.reader_sync from public, anon, authenticated;

create or replace function public.nk_reader_sync_v1(proof text, op text, handle text, payload jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  uid uuid;
  bid integer;
  expected bigint;
  current_revision bigint;
  item jsonb;
begin
  -- Reuse the administrator proof, expiry, subject and row lock checks.
  if public.nk_profile_v1(proof,'label',handle,payload) is null then return null; end if;
  uid := (payload->>'id')::uuid;
  if op = 'save' then
    bid := (payload->>'book')::integer;
    expected := (payload->>'revision')::bigint;
    item := payload->'value';
    if bid is null or expected is null or expected < 0 or item is null then raise invalid_parameter_value; end if;
    if bid = 0 then
      if jsonb_typeof(item) <> 'string' or (item #>> '{}') !~ '^(1[4-9]|[23][0-9]|40)$' then raise invalid_parameter_value; end if;
    else
      if jsonb_typeof(item) <> 'object' or not (item ?& array['chapter','key','y','width','height','start','paragraph','offset','top'])
        or (select count(*) from jsonb_object_keys(item)) <> 9
        or exists(select from jsonb_each(item) e where jsonb_typeof(e.value) <> 'number' or e.value::text !~ '^-?[0-9]{1,10}$')
        or (item->>'chapter')::integer < 1 then raise invalid_parameter_value; end if;
      if bid >= 10001 and not exists(select from nk_accounts.stories where id=bid and visible and head is not null
        and chapters >= (item->>'chapter')::integer) then return null; end if;
    end if;
    select revision into current_revision from nk_accounts.reader_sync where subject=uid and book=bid;
    if coalesce(current_revision,0) = expected then
      insert into nk_accounts.reader_sync(subject,book,story,revision,value)
      values(uid,bid,case when bid>=10001 then bid end,expected+1,item)
      on conflict(subject,book) do update set revision=excluded.revision,value=excluded.value;
    end if;
  elsif op is distinct from 'list' then raise invalid_parameter_value;
  end if;
  return (select coalesce(jsonb_object_agg(book,jsonb_build_object('revision',revision,'value',value)),'{}'::jsonb)
    from nk_accounts.reader_sync where subject=uid and (bid is null or book=bid));
end $$;
revoke all on function public.nk_reader_sync_v1(text,text,text,jsonb) from public, authenticated;
grant execute on function public.nk_reader_sync_v1(text,text,text,jsonb) to anon;
notify pgrst,'reload schema';
commit;
