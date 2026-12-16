-- «Лента дел», этап 2 (founder 2026-12-16 «Начинай», docs/TASK_FEED_PLAN.md): what people do with feed cards — want,
-- not for me (with a reason), more like this, a rating with a remark or wish after a chain, promises made and kept,
-- posts put on the shelf, answers to yesterday's question (only the fact, never the text). Operators read the summary
-- and turn wishes into task drafts (oa_tasks with is_active = false) that they publish themselves.
-- All reads and writes go through the app's API with the service role; there are no client policies.
begin;

create table if not exists public.task_feed_feedback (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  card_kind text not null check (char_length(card_kind) between 1 and 20),
  card_ref text not null default '' check (char_length(card_ref) <= 120),
  action text not null check (action in ('want', 'not_mine', 'more', 'rated', 'recall', 'promise', 'kept', 'shelved')),
  rating smallint check (rating between 0 and 4),
  reason text check (reason in ('boring', 'hard', 'time', 'faith')),
  comment text not null default '' check (char_length(comment) <= 600),
  created_at timestamptz not null default now()
);
create index if not exists task_feed_feedback_recent on public.task_feed_feedback (created_at desc);
create index if not exists task_feed_feedback_user on public.task_feed_feedback (user_id, created_at desc);

alter table public.task_feed_feedback enable row level security;

commit;
