-- «Дело от координатора» по шагам (Evgen 2027-01-01): a step plan is one ask with a list of steps, each one action
-- with an optional link to open and an optional text to copy. step_index is how many steps the person has passed, so
-- after following a link and coming back (or on another device) the card opens on the same step. Plain asks keep
-- steps null; a step plan lives beside the one open plain ask and is not retired by the strategist's replace.
begin;

alter table public.coordinator_asks
  add column if not exists steps jsonb check (steps is null or (jsonb_typeof(steps) = 'array' and jsonb_array_length(steps) between 1 and 30)),
  add column if not exists step_index integer not null default 0 check (step_index >= 0);

commit;
