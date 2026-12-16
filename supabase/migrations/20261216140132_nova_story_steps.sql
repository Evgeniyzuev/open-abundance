-- One private, replaceable agreement per account and story. No user text or chat.
create table public.nova_story_steps (
  user_id uuid not null references auth.users(id) on delete cascade,
  story_key text not null check (story_key in ('editorial_story:oa-friday','editorial_story:oa-garden')),
  revision uuid not null default gen_random_uuid(),
  due_at timestamptz not null,
  smaller boolean not null default false,
  status text not null default 'pending' check (status in ('pending','done','not_yet')),
  primary key (user_id, story_key)
);

alter table public.nova_story_steps enable row level security;
revoke all on public.nova_story_steps from public, anon, authenticated;
grant select, insert, update, delete on public.nova_story_steps to service_role;
