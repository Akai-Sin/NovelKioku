begin;
create table if not exists nk_accounts.reader_progress (
  subject uuid not null references nk_accounts.readers(id) on delete cascade,
  book integer not null,
  story integer references nk_accounts.stories(id) on delete cascade,
  revision bigint not null check(revision>0),
  value jsonb not null check(octet_length(value::text)<=512),
  primary key(subject,book),
  check ((book>=10001 and story is not null and story=book)
      or ((book=0 or book between 1001 and 1006) and story is null))
);
alter table nk_accounts.reader_progress enable row level security;
revoke all on nk_accounts.reader_progress from public,anon,authenticated;

create or replace function public.nk_reader_progress_v1(proof text,op text,handle text,payload jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  uid uuid;
  label text;
  bid integer;
  expected bigint;
  item jsonb;
  stamp bigint;
begin
  if not exists(select from nk_accounts.settings where fingerprint=encode(sha256(convert_to(proof,'UTF8')),'hex'))
    then raise insufficient_privilege; end if;
  select r.id,r.name into uid,label from nk_accounts.reader_sessions t
    join nk_accounts.readers r on r.id=t.subject
    where t.digest=handle and t.expires>clock_timestamp() for share of t;
  if not found then return null; end if;
  if op='save' then
    if label is distinct from payload->>'reader' then raise insufficient_privilege; end if;
    bid:=(payload->>'book')::integer;
    expected:=(payload->>'revision')::bigint;
    item:=payload->'value';
    if expected is null or expected<0 or item is null or bid is null then raise invalid_parameter_value; end if;
    if bid=0 then
      if jsonb_typeof(item)<>'string' or item #>> '{}' !~ '^(1[4-9]|[23][0-9]|40)$' then raise invalid_parameter_value; end if;
    else
      if jsonb_typeof(item)<>'object' or not (item ?& array['chapter','key','y','width','height','start','paragraph','offset','top'])
        or item - array['readAt','end','chapter','key','y','width','height','start','paragraph','offset','top'] <> '{}'::jsonb
        or exists(select from jsonb_each(item-'readAt') e where jsonb_typeof(e.value)<>'number' or e.value::text !~ '^-?[0-9]{1,10}$')
        or (item->>'chapter')::integer<1 or coalesce(item->>'end','0') not in ('0','1')
        or (bid between 1001 and 1006 and (item->>'chapter')::integer>2) then raise invalid_parameter_value; end if;
      if bid>=10001 and not exists(select from nk_accounts.stories where id=bid and visible and head is not null
         and chapters>=(item->>'chapter')::integer) then return null; end if;
      stamp:=floor(extract(epoch from clock_timestamp())*1000)::bigint;
      if expected=0 and payload->>'legacy'='true' then
        stamp:=least(stamp,greatest(0,(item->>'readAt')::bigint));
      end if;
      item:=item||jsonb_build_object('readAt',stamp,'end',coalesce((item->>'end')::integer,0));
    end if;
    if expected=0 then
      insert into nk_accounts.reader_progress values(uid,bid,case when bid>=10001 then bid end,1,item)
        on conflict do nothing;
    else
      update nk_accounts.reader_progress set value=item,revision=revision+1
        where subject=uid and book=bid and revision=expected;
    end if;
  elsif op is distinct from 'list' then raise invalid_parameter_value; end if;
  return (select coalesce(jsonb_object_agg(book,jsonb_build_object('revision',revision,'value',value)),'{}'::jsonb)
    from nk_accounts.reader_progress where subject=uid and (bid is null or book=bid));
end $$;
revoke all on function public.nk_reader_progress_v1(text,text,text,jsonb) from public,authenticated;
grant execute on function public.nk_reader_progress_v1(text,text,text,jsonb) to anon;
notify pgrst,'reload schema';
commit;
