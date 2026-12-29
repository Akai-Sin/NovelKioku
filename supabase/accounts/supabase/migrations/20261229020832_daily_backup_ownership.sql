-- Only the direct database operator can enroll scheduled objects.
begin;
create schema if not exists nk_backup;
revoke all on schema nk_backup from public, anon, authenticated, service_role;
create table if not exists nk_backup.objects (
  object_name text primary key check (object_name ~ '^daily[/-][0-9]{4}-[0-9]{2}-[0-9]{2}\.nkb$'),
  stamp text not null check (length(stamp) between 8 and 300)
);
alter table nk_backup.objects enable row level security;
revoke all on nk_backup.objects from public, anon, authenticated, service_role;
do $$
begin
  if exists (select from pg_roles where rolname in ('anon','authenticated','service_role')
    and (has_schema_privilege(oid,'nk_backup','USAGE') or
         has_table_privilege(oid,'nk_backup.objects','SELECT,INSERT,UPDATE,DELETE'))) then
    raise exception 'Backup registry must be private';
  end if;
end $$;
commit;
