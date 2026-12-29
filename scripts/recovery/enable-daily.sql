-- Operator only, never applied by migration replay. UTC 17:00 is ICT 00:00 the following day.
begin;
do $$
begin
 if exists(select from cron.job where jobname='nk-daily-backup') or
    (select count(*) from vault.decrypted_secrets
     where name in ('nk_daily_url','nk_daily_job','nk_daily_anon') and length(decrypted_secret)>0)<>3 then
  raise exception 'Verify job ownership and vault inputs';
 end if;
end $$;
select cron.schedule('nk-daily-backup','0 17 * * *',$task$
 select net.http_post(
   url:=(select decrypted_secret from vault.decrypted_secrets where name='nk_daily_url'),
   headers:=jsonb_build_object(
    'Content-Type','application/json',
    'Authorization','Bearer '||(select decrypted_secret from vault.decrypted_secrets where name='nk_daily_anon'),
    'x-nk-time',stamp,
    'x-nk-job',encode(extensions.hmac('nk-daily-backup:' || stamp,
      (select decrypted_secret from vault.decrypted_secrets where name='nk_daily_job'),
      'sha256'),'hex')
   ),body:='{}'::jsonb,timeout_milliseconds:=135000
 ) from (select floor(extract(epoch from now()))::bigint::text as stamp) as clock;
$task$);
commit;
