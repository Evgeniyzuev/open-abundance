-- Autoposting for the mentors' season (docs/mentors/AUTOPOST.md).
-- Queued drafts of a series go out one per day at publish_hour_utc, straight from the database (pg_cron), so posts keep
-- coming even when nobody opens the project and without any call to Vercel. Off by default: enabled = false per series
-- until Evgen turns it on.

alter table public.feed_system_story_metadata
  add column if not exists autopost_queued boolean not null default false;

create index if not exists feed_system_story_metadata_autopost_idx
  on public.feed_system_story_metadata (series_key, series_order)
  where autopost_queued;

create table if not exists public.feed_autopost_series (
  series_key text primary key,
  system_account_key text not null,
  enabled boolean not null default false,
  publish_hour_utc smallint not null default 6 check (publish_hour_utc between 0 and 23),
  last_published_on date,
  last_published_post_id uuid,
  updated_at timestamptz not null default now()
);

alter table public.feed_autopost_series enable row level security;
revoke all on table public.feed_autopost_series from anon, authenticated;

insert into public.feed_autopost_series (series_key, system_account_key, enabled, publish_hour_utc)
values ('mark_season', 'mark_sokolov', false, 6), ('alina_season', 'alina_agitova', false, 6)
on conflict (series_key) do nothing;

-- Publishes the next queued draft of every enabled series that has not posted yet today (UTC) once its hour has come.
create or replace function public.publish_autopost_stories()
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  s record;
  next_post uuid;
  today date := (now() at time zone 'utc')::date;
  published integer := 0;
begin
  for s in
    select * from public.feed_autopost_series
    where enabled
      and (last_published_on is null or last_published_on < today)
      and extract(hour from now() at time zone 'utc') >= publish_hour_utc
    for update skip locked
  loop
    select m.post_id into next_post
    from public.feed_system_story_metadata m
    join public.feed_posts p on p.id = m.post_id
    where m.series_key = s.series_key
      and m.system_account_key = s.system_account_key
      and m.autopost_queued
      and p.status = 'draft'
      and p.deleted_at is null
    order by m.series_order
    limit 1;

    continue when next_post is null;

    update public.feed_posts
      set status = 'published', published_at = now(), updated_at = now()
      where id = next_post;
    update public.feed_system_story_metadata
      set autopost_queued = false, updated_at = now()
      where post_id = next_post;
    update public.feed_autopost_series
      set last_published_on = today, last_published_post_id = next_post, updated_at = now()
      where series_key = s.series_key;
    published := published + 1;
  end loop;
  return published;
end;
$$;

revoke all on function public.publish_autopost_stories() from public, anon, authenticated;

-- How many days of posts are left in each series' queue (GET /api/internal/feed/autopost, daily procedure).
create or replace function public.autopost_stock()
returns table (
  series_key text,
  system_account_key text,
  enabled boolean,
  publish_hour_utc smallint,
  last_published_on date,
  queued integer,
  next_order integer
)
language sql
stable
security definer
set search_path = public
as $$
  select s.series_key, s.system_account_key, s.enabled, s.publish_hour_utc, s.last_published_on,
    count(p.id)::integer as queued,
    min(m.series_order)::integer as next_order
  from public.feed_autopost_series s
  left join public.feed_system_story_metadata m
    on m.series_key = s.series_key and m.system_account_key = s.system_account_key and m.autopost_queued
  left join public.feed_posts p
    on p.id = m.post_id and p.status = 'draft' and p.deleted_at is null
  group by s.series_key, s.system_account_key, s.enabled, s.publish_hour_utc, s.last_published_on
  order by s.series_key;
$$;

revoke all on function public.autopost_stock() from public, anon, authenticated;

do $$
begin
  if exists (select 1 from cron.job where jobname = 'open-abundance-autopost-stories') then
    perform cron.unschedule('open-abundance-autopost-stories');
  end if;
  perform cron.schedule(
    'open-abundance-autopost-stories',
    '7 * * * *',
    'select public.publish_autopost_stories();'
  );
end;
$$;
