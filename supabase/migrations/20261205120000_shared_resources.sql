-- «Что у меня простаивает» (founder 2026-12-05, docs/SETTLEMENT_LAYER_AND_RESILIENCE.md 2.3): things, time, skills,
-- space and rides a person is ready to give, lend, sell or swap. Other members see only the title, kind and mode
-- (no name) and ask through «Просьба через Нову», which asks the owner first and keeps double consent.
-- All reads and writes go through the app's API with the service role; there are no client policies.
begin;

create table if not exists public.user_resources (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  title text not null check (char_length(title) between 2 and 80),
  kind text not null check (kind in ('thing', 'time', 'skill', 'space', 'ride')),
  mode text not null check (mode in ('gift', 'lend', 'sell', 'swap')),
  status text not null default 'active' check (status in ('active', 'paused', 'done')),
  asked_count int not null default 0 check (asked_count >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists user_resources_user_idx on public.user_resources (user_id);
create index if not exists user_resources_active_idx on public.user_resources (status, created_at desc);

alter table public.user_resources enable row level security;

commit;
