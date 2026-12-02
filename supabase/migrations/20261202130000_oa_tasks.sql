-- «Задачи проекта» (founder 2026-12-02, docs/COORDINATION_LAYER_PLAN.md). One board of tasks with a schedule (daily,
-- weekly, once), an optional deadline and a reward. Typical tasks are open to anyone with enough Core level and, when
-- asked, the right «Могу» tag; operator tasks are seen only by operators (GROWTH_OPERATOR_USER_IDS) and carry no
-- reward. A person sends a done task with a short note; an operator approves it and the reward is paid once per period.
-- All reads and writes go through the app's API with the service role; there are no client policies.
-- Tables are oa_tasks / oa_task_runs: public.project_tasks already belongs to the open projects catalog (20260612194859).
begin;

create table if not exists public.oa_tasks (
  id uuid primary key default gen_random_uuid(),
  title jsonb not null,
  body jsonb not null default '{}'::jsonb,
  audience text not null default 'open' check (audience in ('open', 'operator')),
  schedule text not null default 'once' check (schedule in ('daily', 'weekly', 'once')),
  due_on date,
  min_level int not null default 0 check (min_level >= 0),
  skill_tag text,
  core_reward numeric(30, 12) not null default 0 check (core_reward >= 0),
  wallet_reward numeric(30, 12) not null default 0 check (wallet_reward >= 0),
  needs_review boolean not null default true,
  sort_order int not null default 100,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  check (audience = 'open' or (core_reward = 0 and wallet_reward = 0))
);

create table if not exists public.oa_task_runs (
  id uuid primary key default gen_random_uuid(),
  task_id uuid not null references public.oa_tasks (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  -- 'YYYY-MM-DD' for daily, 'YYYY-Www' for weekly, 'once' for one-time tasks (UTC).
  period text not null,
  status text not null default 'submitted' check (status in ('submitted', 'approved', 'rejected')),
  note text not null default '' check (char_length(note) <= 1000),
  core_reward numeric(30, 12) not null default 0,
  wallet_reward numeric(30, 12) not null default 0,
  reviewed_by uuid references auth.users (id) on delete set null,
  reviewed_at timestamptz,
  created_at timestamptz not null default now(),
  unique (task_id, user_id, period)
);
create index if not exists oa_task_runs_user on public.oa_task_runs (user_id, created_at desc);
create index if not exists oa_task_runs_review on public.oa_task_runs (created_at) where status = 'submitted';

alter table public.oa_tasks enable row level security;
alter table public.oa_task_runs enable row level security;

alter table public.wallet_ledger drop constraint if exists wallet_ledger_source_type_check;
alter table public.wallet_ledger add constraint wallet_ledger_source_type_check check (source_type in (
  'challenge', 'core_topup', 'marketplace_deal', 'wallet_transfer', 'crypto_deposit', 'crypto_withdrawal', 'p2p_ad',
  'p2p_order', 'p2p_recovery', 'p2p_collateral', 'manual', 'system', 'word_pledge', 'core_installment', 'project_task'
));

-- Approve (pay the task's reward once) or reject a sent run. Called by the API for operators only.
create or replace function public.review_oa_task_run(p_run_id uuid, p_approve boolean, p_reviewer uuid)
returns table (run_status text, paid_core numeric, paid_wallet numeric)
language plpgsql
security definer
set search_path = public
as $$
declare
  run public.oa_task_runs%rowtype;
  task public.oa_tasks%rowtype;
  wallet public.wallet_accounts%rowtype;
  next_wallet numeric(30, 12);
begin
  select * into run from public.oa_task_runs where id = p_run_id for update;
  if not found then raise exception 'Task run was not found.' using errcode = 'P0002'; end if;
  if run.status <> 'submitted' then
    return query select run.status, run.core_reward, run.wallet_reward;
    return;
  end if;
  select * into task from public.oa_tasks where id = run.task_id;
  if not p_approve then
    update public.oa_task_runs set status = 'rejected', reviewed_by = p_reviewer, reviewed_at = now() where id = run.id;
    return query select 'rejected'::text, 0::numeric, 0::numeric;
    return;
  end if;
  if task.core_reward > 0 then
    update public.core_accounts set balance = balance + task.core_reward, updated_at = now() where user_id = run.user_id;
    if not found then raise exception 'Core account is not created yet.' using errcode = 'P0002'; end if;
  end if;
  if task.wallet_reward > 0 then
    select * into wallet from public.wallet_accounts where user_id = run.user_id for update;
    if not found then raise exception 'Wallet is not created yet.' using errcode = 'P0002'; end if;
    next_wallet := wallet.balance + task.wallet_reward;
    update public.wallet_accounts set balance = next_wallet, updated_at = now() where user_id = run.user_id;
    insert into public.wallet_ledger (user_id, direction, amount, currency_code, operation_type, source_type, source_id, balance_after, idempotency_key, metadata)
    values (run.user_id, 'credit', task.wallet_reward, wallet.currency_code, 'challenge_reward', 'project_task', run.id, next_wallet, 'project_task:' || run.id::text || ':wallet', jsonb_build_object('task_id', task.id, 'period', run.period))
    on conflict (idempotency_key) where idempotency_key is not null do nothing;
  end if;
  update public.oa_task_runs
  set status = 'approved', core_reward = task.core_reward, wallet_reward = task.wallet_reward, reviewed_by = p_reviewer, reviewed_at = now()
  where id = run.id;
  return query select 'approved'::text, task.core_reward, task.wallet_reward;
end;
$$;
revoke all on function public.review_oa_task_run(uuid, boolean, uuid) from public, anon, authenticated;

-- Starting tasks. Operator tasks: the founder's own routine. Open tasks: work anyone can take that grows OA.
insert into public.oa_tasks (id, title, body, audience, schedule, min_level, skill_tag, core_reward, wallet_reward, needs_review, sort_order) values
('d2a0c0de-0000-4000-8000-000000000001', '{"ru": "Проверить светофор и горячий кошелёк", "en": "Check the traffic light and the hot wallet"}', '{"ru": "Если светофор жёлтый или красный, пополни горячий кошелёк до 30$.", "en": "If the light is yellow or red, top the hot wallet up to $30."}', 'operator', 'daily', 0, null, 0, 0, false, 10),
('d2a0c0de-0000-4000-8000-000000000002', '{"ru": "Выбрать решение недели", "en": "Pick the decision of the week"}', '{"ru": "Прочитай сводку недели и выбери один из готовых вариантов в чате проекта.", "en": "Read the weekly summary and pick one of the ready options in the project chat."}', 'operator', 'weekly', 0, null, 0, 0, false, 20),
('d2a0c0de-0000-4000-8000-000000000003', '{"ru": "Отправить 5 писем ведущим сообществ", "en": "Send 5 letters to community hosts"}', '{"ru": "Тексты готовит ИИ, ты отправляешь от своего имени.", "en": "AI drafts the texts; you send them in your own name."}', 'operator', 'weekly', 0, null, 0, 0, false, 30),
('d2a0c0de-0000-4000-8000-000000000004', '{"ru": "Перевести резерв на мультиподпись", "en": "Move the reserve to a multisig"}', '{"ru": "Мультиподпись 2 из 3 на multisig.ton.org, в чат только адрес.", "en": "A 2-of-3 multisig on multisig.ton.org; send only the address to the chat."}', 'operator', 'once', 0, null, 0, 0, false, 40),
('d2a0c0de-0000-4000-8000-000000000011', '{"ru": "Честный отзыв о первых днях", "en": "An honest review of your first days"}', '{"ru": "Напиши 3–5 предложений: что понравилось, что непонятно, что бы ты изменил. Критика тоже засчитывается.", "en": "Write 3-5 sentences: what you liked, what was unclear, what you would change. Criticism counts too."}', 'open', 'once', 0, null, 0.5, 0, true, 110),
('d2a0c0de-0000-4000-8000-000000000012', '{"ru": "Найди 3 сообщества для OA", "en": "Find 3 communities for OA"}', '{"ru": "Пришли ссылки на 3 живых сообщества (50–500 человек), где ищут свободы, взаимопомощи или своего дела, и по строчке, почему им подойдёт OA.", "en": "Send links to 3 live communities (50-500 people) looking for freedom, mutual help or their own business, with a line each on why OA fits them."}', 'open', 'weekly', 1, null, 1, 0, true, 120),
('d2a0c0de-0000-4000-8000-000000000013', '{"ru": "Расскажи об OA в своём чате или канале", "en": "Tell your chat or channel about OA"}', '{"ru": "Своими словами, без обещаний дохода. Пришли ссылку на пост.", "en": "In your own words, without income promises. Send a link to the post."}', 'open', 'weekly', 1, null, 1, 0, true, 130),
('d2a0c0de-0000-4000-8000-000000000014', '{"ru": "Переведи страницу FAQ", "en": "Translate an FAQ page"}', '{"ru": "Выбери страницу из open-abundance.vercel.app/guide и переведи на язык, который знаешь хорошо. Пришли текст или ссылку на документ.", "en": "Pick a page from open-abundance.vercel.app/guide and translate it into a language you know well. Send the text or a link to a document."}', 'open', 'once', 2, null, 2, 0, true, 140)
on conflict (id) do nothing;

commit;
