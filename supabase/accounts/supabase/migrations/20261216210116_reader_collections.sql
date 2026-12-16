begin;
-- Reader identities never enter auth.users, nk_accounts.sessions or the archive.
create table if not exists nk_accounts.readers (
 id uuid primary key default gen_random_uuid(),
 name text unique not null check(name ~ '^[a-z0-9_]{3,32}$'),
 verifier text not null check(verifier ~ '^[0-9a-f]{64}$')
);
create table if not exists nk_accounts.reader_sessions (
 digest text primary key check(digest ~ '^[0-9a-f]{64}$'),
 subject uuid not null references nk_accounts.readers on delete cascade,
 expires timestamptz not null
);
create table if not exists nk_accounts.personal (
 subject uuid primary key, revision bigint not null check(revision>0),
 content jsonb not null check(jsonb_typeof(content)='object' and octet_length(content::text)<=65536)
);
alter table nk_accounts.readers enable row level security;
alter table nk_accounts.reader_sessions enable row level security;
alter table nk_accounts.personal enable row level security;
revoke all on nk_accounts.readers,nk_accounts.reader_sessions,nk_accounts.personal from public,anon,authenticated;

create or replace function public.nk_personal_v1(proof text,op text,handle text,payload jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
 uid uuid;
 label text;
 state nk_accounts.personal;
 expected bigint;
begin
 if not exists(select from nk_accounts.settings where fingerprint=encode(sha256(convert_to(proof,'UTF8')),'hex'))
   or handle is null or handle !~ '^[0-9a-f]{64}$' then raise insufficient_privilege; end if;
 if op in ('join','login') then
   delete from nk_accounts.reader_sessions where expires<=now();
   if op='join' then
     insert into nk_accounts.readers(name,verifier) values(payload->>'name',payload->>'verifier')
       on conflict do nothing returning id into uid;
   else
     select id into uid from nk_accounts.readers where name=payload->>'name' and verifier=payload->>'verifier';
   end if;
   if uid is null then return null; end if;
   insert into nk_accounts.reader_sessions values(handle,uid,now()+interval '400 days');
   return 'true'::jsonb;
 elsif op='logout' then
   delete from nk_accounts.reader_sessions where digest=handle;
   return 'true'::jsonb;
 elsif op not in ('get','save') then raise invalid_parameter_value;
 end if;
 if payload ? 'id' then
   if public.nk_profile_v1(proof,'label',handle,payload) is null then return null; end if;
   uid:=(payload->>'id')::uuid;
 else
   select r.id,r.name into uid,label from nk_accounts.reader_sessions t
     join nk_accounts.readers r on r.id=t.subject where t.digest=handle and t.expires>now() for share;
   if not found then return null; end if;
 end if;
 if op='save' then
   if label is distinct from payload->>'reader' then raise insufficient_privilege; end if;
   expected:=(payload->>'revision')::bigint;
   if expected=0 then
     insert into nk_accounts.personal values(uid,1,payload->'content') on conflict do nothing;
   else
     update nk_accounts.personal set content=payload->'content',revision=revision+1
       where subject=uid and revision=expected;
   end if;
 end if;
 select * into state from nk_accounts.personal where subject=uid;
 return jsonb_build_object('reader',label,'data',coalesce(state.content,'{"favorites":[],"collections":[]}'::jsonb)
   || jsonb_build_object('revision',coalesce(state.revision,0)));
end $$;
revoke all on function public.nk_personal_v1(text,text,text,jsonb) from public,authenticated;
grant execute on function public.nk_personal_v1(text,text,text,jsonb) to anon;
notify pgrst,'reload schema';
commit;
