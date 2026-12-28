begin;
do $$
declare
 p text:=repeat('a',64);
 h text:=repeat('b',64);
 payload jsonb:='{"reader":true,"name":"device_fixture","label":"Không rõ"}';
 uid uuid;
begin
 if exists(select from pg_class where oid in ('nk_accounts.sessions'::regclass,'nk_accounts.reader_sessions'::regclass)
   and (not relrowsecurity or has_table_privilege('anon',oid,'select') or has_table_privilege('authenticated',oid,'delete')))
   or has_function_privilege('authenticated','public.nk_devices(text,text,text,jsonb)','execute')
 then raise exception 'device grants'; end if;
 update nk_accounts.settings set fingerprint=encode(sha256(convert_to(p,'UTF8')),'hex');
 begin
   perform public.nk_devices(h,'list',h,payload);
   raise exception 'invalid proof accepted';
 exception when insufficient_privilege then null;
 end;
 insert into nk_accounts.readers(name,verifier) values('device_fixture',h) returning id into uid;
 insert into nk_accounts.reader_sessions(digest,subject,expires) values
   (h,uid,now()-interval '1 hour'),(p,uid,now()+interval '1 day');
 if public.nk_devices(p,'list',h,payload) is not null or
    jsonb_array_length(public.nk_devices(p,'list',p,payload)) is distinct from 1
 then raise exception 'expired session accepted'; end if;
 if public.nk_devices(p,'others',p,payload) is not null then raise exception 'missing current accepted'; end if;
end $$;
rollback;
