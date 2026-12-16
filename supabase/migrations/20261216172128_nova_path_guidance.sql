-- One optional coaching choice and at most one reminder. No goal text or chat.
create table public.nova_path_guidance (
  user_id uuid primary key references auth.users(id) on delete cascade,
  revision uuid not null default gen_random_uuid(),
  interest text not null check (interest in ('wallet','wish','skip')),
  target_kind text check (target_kind in ('wish','task')),
  target_id uuid,
  due_at timestamptz,
  outcome text check (outcome in ('done','smaller')),
  check ((target_kind is null) = (target_id is null)),
  check ((target_id is null and due_at is null and outcome is null)
      or (target_id is not null and (due_at is null) <> (outcome is null)))
);
alter table public.nova_path_guidance enable row level security;
revoke all on public.nova_path_guidance from public, anon, authenticated;
grant select,insert,update,delete on public.nova_path_guidance to service_role;
