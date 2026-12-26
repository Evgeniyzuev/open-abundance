-- «Найди мне лучше» — the morning find (founder 2026-12-26, docs/LIFE_LOOP_PLAN.md 4.1, LIFE-001). A newcomer names
-- one spend or wish; Nova's three ways are prepared at once and open the next local morning at 08:00 (ready_at). The
-- morning notice goes from the database through the usual notification event (in-app + web push + Telegram copy), so
-- there is no extra Vercel call. Only the server (service role) reads and writes the table.

create table if not exists public.nova_finds (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  request text not null check (char_length(request) between 3 and 300),
  locale text not null default 'ru' check (locale in ('ru', 'en')),
  timezone text not null default 'UTC',
  say text,
  variants jsonb not null default '[]'::jsonb,
  listings jsonb,
  ready_at timestamptz not null,
  notified_at timestamptz,
  status text not null default 'waiting' check (status in ('waiting', 'rated')),
  rating text check (rating is null or rating in ('fit', 'saved', 'not')),
  saved_amount numeric(12, 2) check (saved_amount is null or saved_amount > 0),
  rated_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists nova_finds_user_idx on public.nova_finds (user_id, created_at desc);
create index if not exists nova_finds_notify_idx on public.nova_finds (ready_at) where notified_at is null;

alter table public.nova_finds enable row level security;
revoke all on public.nova_finds from anon, authenticated;

-- Every 10 minutes: finds whose morning came get one notice (idempotent per find).
create or replace function public.dispatch_nova_finds()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  entry record;
  sent integer := 0;
  short_request text;
begin
  for entry in
    select id, user_id, request, locale from public.nova_finds
    where notified_at is null and ready_at <= now() and ready_at > now() - interval '2 days'
    order by ready_at
    limit 500
  loop
    short_request := case when char_length(entry.request) > 60 then left(entry.request, 59) || '…' else entry.request end;
    perform public.create_notification_event_raw(
      'nova.find_ready',
      'reminders',
      'nova_find',
      entry.id::text,
      case when entry.locale = 'en' then 'Nova found options 🔎' else 'Нова нашла варианты 🔎' end,
      case when entry.locale = 'en'
        then 'For «' || short_request || '»: 3 ways and what members offer'
        else 'Для «' || short_request || '»: 3 способа и что есть у участников' end,
      '/?view=home&find=' || entry.id::text,
      array[entry.user_id],
      'nova_find:' || entry.id::text,
      jsonb_build_object('find_id', entry.id),
      true
    );
    update public.nova_finds set notified_at = now() where id = entry.id;
    sent := sent + 1;
  end loop;
  -- Asks older than two days that were never announced (the job was off) are marked so they are not sent late.
  update public.nova_finds set notified_at = now() where notified_at is null and ready_at <= now() - interval '2 days';
  return sent;
end;
$$;

revoke all on function public.dispatch_nova_finds() from public, anon, authenticated;

do $$
begin
  if exists (select 1 from cron.job where jobname = 'open-abundance-nova-finds') then
    perform cron.unschedule('open-abundance-nova-finds');
  end if;
  perform cron.schedule(
    'open-abundance-nova-finds',
    '*/10 * * * *',
    'select public.dispatch_nova_finds();'
  );
end;
$$;
