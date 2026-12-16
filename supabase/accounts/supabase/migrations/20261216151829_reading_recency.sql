begin;
-- Keep pre-existing anchors and the v1 response intact for rollback.
alter table nk_accounts.reader_sync add column if not exists read_ms bigint;
alter table nk_accounts.reader_sync add column if not exists at_end boolean not null default false;

create or replace function public.nk_reader_sync_v2(proof text, op text, handle text, payload jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  uid uuid;
  bid integer;
  expected bigint;
  accepted boolean := false;
  finished boolean := false;
  result jsonb;
begin
  if op = 'save' and (payload->>'book')::integer > 0 then
    -- Serialize with v1 on the administrator row before checking the revision.
    if public.nk_profile_v1(proof,'label',handle,payload) is null then return null; end if;
    uid := (payload->>'id')::uuid;
    bid := (payload->>'book')::integer;
    expected := (payload->>'revision')::bigint;
    accepted := expected = coalesce((select revision from nk_accounts.reader_sync
      where subject=uid and book=bid),0);
    finished := coalesce(payload #>> '{value,end}', '0') = '1';
    payload := payload #- '{value,readAt}' #- '{value,end}';
  end if;
  result := public.nk_reader_sync_v1(proof,op,handle,payload);
  if result is null then return null; end if;
  uid := (payload->>'id')::uuid;
  if accepted then
    update nk_accounts.reader_sync set read_ms=floor(extract(epoch from clock_timestamp())*1000)::bigint,
      at_end=finished where subject=uid and book=bid and revision=expected+1;
  end if;
  return (select coalesce(jsonb_object_agg(e.key,
    case when r.read_ms is null then e.value else jsonb_set(e.value,'{value}',
      (e.value->'value') || jsonb_build_object('readAt',r.read_ms,'end',r.at_end::integer)) end),'{}'::jsonb)
    from jsonb_each(result) e join nk_accounts.reader_sync r on r.subject=uid and r.book=e.key::integer);
end $$;
revoke all on function public.nk_reader_sync_v2(text,text,text,jsonb) from public, authenticated;
grant execute on function public.nk_reader_sync_v2(text,text,text,jsonb) to anon;
notify pgrst,'reload schema';
commit;
