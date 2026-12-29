-- Operator prerequisites only. No job or credential is installed by replay.
begin;
create extension if not exists pg_cron;
create extension if not exists pg_net with schema extensions;
do $$
begin
  if exists (select from pg_roles r where rolname in ('anon','authenticated')
    and (has_table_privilege(r.oid,'cron.job','INSERT')
      or has_table_privilege(r.oid,'vault.decrypted_secrets','SELECT'))) then
    raise exception 'Private scheduler prerequisites failed';
  end if;
end $$;
commit;
