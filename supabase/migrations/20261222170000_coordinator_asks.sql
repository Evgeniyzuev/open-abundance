-- «Дело от координатора» (Evgen 2026-12-22, docs/GROWTH_LOOP.md): the growth-loop strategist gives one person one
-- concrete thing to do with a reason, and asks one question. The person answers in the app: a one-tap outcome, an
-- optional answer and an optional note on what got in the way of the approach itself. The strategist reads the answers
-- on its next morning run. First only for the founder; the table is per person so it can later reach everyone.
-- Reads and writes go through the app's API with the service role; there are no client policies.
begin;

create table if not exists public.coordinator_asks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  title text not null check (char_length(title) between 3 and 140),
  body text not null default '' check (char_length(body) <= 800),
  why text not null default '' check (char_length(why) <= 400),
  question text not null default '' check (char_length(question) <= 300),
  loop_ref text check (loop_ref is null or loop_ref ~ '^GL-[0-9]{3,}$'),
  due_on date,
  is_active boolean not null default true,
  outcome text check (outcome is null or outcome in ('done', 'partly', 'not_done', 'not_now')),
  answer text not null default '' check (char_length(answer) <= 1000),
  approach_note text not null default '' check (char_length(approach_note) <= 1000),
  answered_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists coordinator_asks_open on public.coordinator_asks (user_id, created_at desc) where is_active and answered_at is null;
create index if not exists coordinator_asks_answered on public.coordinator_asks (answered_at desc) where answered_at is not null;

alter table public.coordinator_asks enable row level security;

commit;
