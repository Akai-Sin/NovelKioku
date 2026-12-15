begin;
create table if not exists nk_accounts.profiles (
  subject uuid primary key references nk_accounts.administrator(subject) on delete cascade,
  display_name text not null check (char_length(display_name) between 1 and 32),
  avatar text check (octet_length(avatar) <= 80000 and avatar like 'data:image/jpeg;base64,%')
);
alter table nk_accounts.profiles enable row level security;
revoke all on nk_accounts.profiles from public, anon, authenticated;

create or replace function public.nk_profile_v1(proof text, op text, handle text, payload jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  owner_id uuid;
  result jsonb;
begin
  if not exists(select from nk_accounts.settings where fingerprint=encode(sha256(convert_to(proof,'UTF8')),'hex'))
    or handle is null or handle !~ '^[a-f0-9]{64}$' then raise insufficient_privilege; end if;
  select s.subject into owner_id from nk_accounts.sessions s
    join nk_accounts.administrator a on a.subject=s.subject
    where s.digest=handle and s.expires>clock_timestamp() and s.subject=(payload->>'id')::uuid
    for update of a;
  if owner_id is null then return null; end if;
  if op='revoke' then
    delete from nk_accounts.sessions where subject=owner_id;
    return 'true'::jsonb;
  elsif op='save' then
    insert into nk_accounts.profiles(subject,display_name,avatar)
      values(owner_id,payload->>'displayName',payload->>'avatar')
      on conflict(subject) do update set display_name=excluded.display_name,avatar=excluded.avatar;
  elsif op is distinct from 'get' and op is distinct from 'label' then raise invalid_parameter_value;
  end if;
  select jsonb_build_object('displayName',display_name,'avatar',case when op='label' then null else avatar end)
    into result from nk_accounts.profiles where subject=owner_id;
  return coalesce(result, jsonb_build_object('displayName','Akai Sin','avatar',null));
end $$;
revoke all on function public.nk_profile_v1(text,text,text,jsonb) from public, authenticated;
grant execute on function public.nk_profile_v1(text,text,text,jsonb) to anon;
notify pgrst,'reload schema';
commit;
