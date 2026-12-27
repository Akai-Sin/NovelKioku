begin;
-- Forget the actual anchor and timestamp. Keep the revision so stale saves
-- (including revision-zero legacy imports) cannot recreate the old position.
create or replace function public.nk_clear_history(proof text, handle text, payload jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  uid uuid;
  ids integer[];
  wipe boolean;
  is_reader boolean := payload ? 'reader';
begin
  if is_reader then
    if not exists(select from nk_accounts.settings where fingerprint=encode(sha256(convert_to(proof,'UTF8')),'hex'))
      then raise insufficient_privilege; end if;
    select r.id into uid from nk_accounts.reader_sessions t
      join nk_accounts.readers r on r.id=t.subject
      where t.digest=handle and t.expires>clock_timestamp() and r.name=payload->>'reader'
      for share of t;
    if not found then raise insufficient_privilege; end if;
  else
    if public.nk_profile_v1(proof,'label',handle,payload) is null then raise insufficient_privilege; end if;
    uid := (payload->>'id')::uuid;
  end if;
  if jsonb_typeof(payload->'all') is distinct from 'boolean'
    or jsonb_typeof(payload->'books') is distinct from 'array' then raise invalid_parameter_value; end if;
  wipe := (payload->>'all')::boolean;
  if exists(select from jsonb_array_elements(payload->'books') b
    where jsonb_typeof(b)<>'number' or b::text !~ '^[1-9][0-9]{0,9}$') then raise invalid_parameter_value; end if;
  ids := array(select distinct b::integer from jsonb_array_elements_text(payload->'books') b order by 1);
  if (not wipe and cardinality(ids)=0) or cardinality(ids)<>jsonb_array_length(payload->'books')
    or exists(select from unnest(ids) b where b not between 1001 and 1006 and b<10001)
    then raise invalid_parameter_value; end if;

  -- Include pending first saves for visible stories. Never create references to
  -- private works. A full clear also covers previously read, withdrawn works.
  if is_reader then
    insert into nk_accounts.reader_progress(subject,book,story,revision,value)
      select uid,b,case when b>=10001 then b end,1,'"removed"'::jsonb from unnest(ids) b
      where b<10001 or exists(select from nk_accounts.stories where id=b and visible and head is not null)
      on conflict do nothing;
    update nk_accounts.reader_progress set value='"removed"'::jsonb,revision=revision+1
      where subject=uid and book>0 and (book=any(ids) or (wipe and value<>'"removed"'::jsonb));
    return public.nk_reader_progress_v1(proof,'list',handle,payload);
  else
    insert into nk_accounts.reader_sync(subject,book,story,revision,value)
      select uid,b,case when b>=10001 then b end,1,'"removed"'::jsonb from unnest(ids) b
      where b<10001 or exists(select from nk_accounts.stories where id=b and visible and head is not null)
      on conflict do nothing;
    update nk_accounts.reader_sync set value='"removed"'::jsonb,revision=revision+1,read_ms=null,at_end=false
      where subject=uid and book>0 and (book=any(ids) or (wipe and value<>'"removed"'::jsonb));
    return public.nk_reader_sync_v2(proof,'list',handle,payload);
  end if;
end $$;
revoke all on function public.nk_clear_history(text,text,jsonb) from public,authenticated;
grant execute on function public.nk_clear_history(text,text,jsonb) to anon;
notify pgrst,'reload schema';
commit;
