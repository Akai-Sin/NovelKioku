begin;
do $$
declare
 p text:=repeat('1',64);
 k text:=repeat('2',64);
 a text:=repeat('3',64);
 h text:=repeat('4',64);
 args jsonb:=jsonb_build_object('principal',k,'address',a,'cap',h,'verifier',h);
begin
 if exists(select from pg_class where oid in ('nk_accounts.google_links'::regclass,'nk_accounts.recovery'::regclass,'nk_accounts.mail_budget'::regclass)
 and (not relrowsecurity or has_table_privilege('anon',oid,'select') or has_table_privilege('authenticated',oid,'insert')))
 then raise exception 'recovery grants'; end if;
 update nk_accounts.settings set fingerprint=encode(sha256(convert_to(p,'UTF8')),'hex');
 begin
  perform public.nk_recovery(h,'status',h,args);
  raise exception 'invalid proof accepted';
 exception when insufficient_privilege then null;
 end;
 insert into nk_accounts.recovery(principal,subject,administrator,verified,ticket,reset_by)
 values(k,gen_random_uuid(),false,a,h,clock_timestamp()-interval '1 second');
 if public.nk_recovery(p,'redeem',h,args) is not null then raise exception 'expired reset'; end if;
 for n in 1..4 loop
   if public.nk_recovery(p,'forgot',h,args) is distinct from 'true'::jsonb then raise exception 'reservation'; end if;
 end loop;
 if public.nk_recovery(p,'forgot',h,args) is not null then raise exception 'address throttle'; end if;
 delete from nk_accounts.mail_budget;
 insert into nk_accounts.mail_budget(address) select k from generate_series(1,80);
 if public.nk_recovery(p,'forgot',h,args) is not null then raise exception 'daily throttle'; end if;
end $$;
rollback;
