-- Founder rule 2026-12-21: new system tasks only when the result is checked automatically and helps the system grow.
-- The eight manual launch-week tasks (20261221090000) and the manual FAQ translation task are switched off, not deleted,
-- so any run already submitted keeps its history. Safe whether or not 20261221090000 has been applied.
begin;

update public.oa_tasks
set is_active = false
where id in (
  'd2a0c0de-0000-4000-8000-000000000014',
  'd2a0c0de-0000-4000-8000-000000000021',
  'd2a0c0de-0000-4000-8000-000000000022',
  'd2a0c0de-0000-4000-8000-000000000023',
  'd2a0c0de-0000-4000-8000-000000000024',
  'd2a0c0de-0000-4000-8000-000000000025',
  'd2a0c0de-0000-4000-8000-000000000026',
  'd2a0c0de-0000-4000-8000-000000000027',
  'd2a0c0de-0000-4000-8000-000000000028'
);

commit;
