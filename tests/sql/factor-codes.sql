begin;
do $$
begin
 if exists(select from pg_class where oid='nk_accounts.factor_codes'::regclass and
    (not relrowsecurity or has_table_privilege('anon',oid,'select,insert,delete,update')
    or has_table_privilege('authenticated',oid,'select,insert,delete,update')))
    or has_function_privilege('authenticated','public.nk_factor_codes(text,text,text,jsonb)','execute')
    or has_function_privilege('authenticated','public.nk_lost_factor(text,text,text,jsonb)','execute')
 then raise exception 'factor code grants'; end if;
 begin
   perform public.nk_factor_codes(null,'consume',repeat('a',64),jsonb_build_object('id',gen_random_uuid(),'factor',gen_random_uuid()));
   raise exception 'missing proof accepted';
 exception when insufficient_privilege then null;
 end;
 begin
   perform public.nk_lost_factor(null,'begin',repeat('a',64),'{}');
   raise exception 'missing recovery proof accepted';
 exception when insufficient_privilege then null;
 end;
end $$;
rollback;
