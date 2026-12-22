-- «Сделает ИИ» content orders (CONTENT-001, docs/CONTENT_ON_DEMAND_PLAN.md §8б, Evgen 2026-12-22): a person orders a
-- postcard with their own prompt and an optional reference picture; an executor (ChatGPT through the operator screen
-- /made/queue, or a worker token) takes it, returns the picture, and the person leaves feedback. First only for the
-- founder (CONTENT_ORDERS_USER_IDS / GROWTH_OPERATOR_USER_IDS). Pictures live in R2 under orders/; the table keeps keys.
-- Reads and writes go through the app's API with the service role; there are no client policies.
begin;

create table if not exists public.content_orders (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  kind text not null default 'postcard_art' check (kind in ('postcard_art')),
  prompt text not null check (char_length(prompt) between 10 and 1500),
  recipient_name text not null default '' check (char_length(recipient_name) <= 40),
  reference_key text check (reference_key is null or reference_key ~ '^orders/ref/[0-9a-f]{16}/[0-9a-f-]{36}\.(jpg|png|webp)$'),
  reference_consent_at timestamptz,
  status text not null default 'queued' check (status in ('queued', 'in_work', 'done', 'failed', 'cancelled')),
  claimed_at timestamptz,
  result_key text check (result_key is null or result_key ~ '^orders/result/[0-9a-f-]{36}/[0-9a-f-]{36}\.(jpg|png|webp)$'),
  worker_note text not null default '' check (char_length(worker_note) <= 500),
  delivered_at timestamptz,
  rating text check (rating is null or rating in ('love', 'ok', 'bad')),
  feedback text not null default '' check (char_length(feedback) <= 1000),
  feedback_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (reference_key is null or reference_consent_at is not null)
);
create index if not exists content_orders_owner on public.content_orders (user_id, created_at desc);
create index if not exists content_orders_queue on public.content_orders (created_at) where status in ('queued', 'in_work');

alter table public.content_orders enable row level security;

commit;
