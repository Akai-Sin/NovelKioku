import { query } from "./hosted-sql.ts";

// Only aggregate the existing bounded projection inside the database.
export const summaryQuery = `with clock as (
  select (now() at time zone 'Asia/Ho_Chi_Minh')::date as day
), window_start as (
  select day, day::timestamp at time zone 'Asia/Ho_Chi_Minh' as midnight from clock
), runs as (
  select d.status, j.active, j.schedule
  from cron.job j join cron.job_run_details d using(jobid) cross join window_start
  where j.jobname = 'nk-daily-backup'
    and d.start_time >= midnight and d.start_time < midnight + interval '3 minutes'
), replies as (
  select status_code, timed_out, error_msg, content::jsonb as result
  from net._http_response cross join window_start
  where created >= midnight and created < midnight + interval '3 minutes'
), projection as materialized (${query})
select
  to_char(day,'YYYY-MM-DD') as day,
  (select count(*) = 1 and bool_and(active and schedule = '0 17 * * *'
    and status = 'succeeded') from runs) as scheduled,
  (select count(*) from replies) as responses,
  (select max(status_code) from replies) as status,
  (select bool_and(timed_out is false and error_msg is null) from replies) as clean,
  (select bool_and(result->'verified' = 'true'::jsonb
    and result->>'day' = to_char(day,'YYYY-MM-DD')) from replies) as verified,
  (select max((result->>'bytes')::integer) from replies) as bytes,
  exists(select from nk_backup.objects where object_name =
    'daily/' || to_char(day,'YYYY-MM-DD') || '.nkb') as r2,
  exists(select from nk_backup.objects where object_name =
    'daily-' || to_char(day,'YYYY-MM-DD') || '.nkb') as drive,
  (select max(jsonb_array_length(value)) from projection,
    jsonb_each(snapshot::jsonb)) as "maxRows",
  (select octet_length(snapshot) from projection) as "metadataBytes",
  (select coalesce(sum((value->>'bytes')::integer),0) from projection,
    jsonb_array_elements(snapshot::jsonb->'editions')) as "editionBytes"
from window_start`;
