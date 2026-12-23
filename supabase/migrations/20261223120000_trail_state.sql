-- «Тропа роста»: the backpack, the journal of meetings and the forage counters follow the person to other devices.
-- Until now they lived only in the browser (localStorage). This is a cosmetic collection: nothing here pays or opens anything.
-- Reads and writes go through the app's API with the service role; there are no client policies.
begin;

create table if not exists public.trail_state (
  user_id uuid primary key references auth.users (id) on delete cascade,
  pack jsonb not null default '{}'::jsonb,
  journal jsonb not null default '{}'::jsonb,
  forage jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now(),
  constraint trail_state_size check (pg_column_size(pack) + pg_column_size(journal) + pg_column_size(forage) < 65536)
);

alter table public.trail_state enable row level security;

commit;
