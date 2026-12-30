-- Halfway reminders. Per device we keep only: are reminders switched on, and the latest issue it got halfway through.
alter table public.push_subs add column if not exists remind boolean not null default false;
alter table public.push_subs add column if not exists half_issue integer;
alter table public.push_config add column if not exists last_remind date;

-- 4pm UK on Friday, Saturday and Sunday (15:00 or 16:00 UTC, depending on the clocks).
select cron.schedule('scoop-halfway-reminder', '0 15,16 * * 5,6,0', $$
  select net.http_post(
    url := 'https://hoxkqtlnladtcjimuqqd.supabase.co/functions/v1/push',
    body := '{"action":"remind"}'::jsonb,
    headers := '{"Content-Type":"application/json"}'::jsonb,
    timeout_milliseconds := 60000
  ) where extract(hour from (now() at time zone 'Europe/London')) = 16;
$$);
