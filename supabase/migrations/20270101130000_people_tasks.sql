-- People tasks (founder 2027-01-01, docs/PEOPLE_TASKS.md): where people and their own accounts are needed, tasks with an
-- automatic check or a check in the daily coordinator report. They live on the existing «Задачи проекта» board
-- (oa_tasks), share one weekly reward budget (oa_task_budgets, changeable at any time), and the invite task pays
-- nothing itself, because the referral program already pays for each person who did a first task.
-- The two manual weekly tasks they replace (find 3 communities, tell your chat) are switched off, not deleted.
begin;

alter table public.oa_tasks add column if not exists auto_check text;
alter table public.oa_tasks drop constraint if exists oa_tasks_auto_check_check;
alter table public.oa_tasks add constraint oa_tasks_auto_check_check check (auto_check is null or auto_check in ('social_post', 'referral_active'));
alter table public.oa_tasks add column if not exists task_group text;

-- The post a «social_post» run was paid for: one post counts once, for anyone.
alter table public.oa_task_runs add column if not exists proof_url text;
create unique index if not exists oa_task_runs_proof_url_once on public.oa_task_runs (proof_url) where proof_url is not null and status <> 'rejected';

create table if not exists public.oa_task_budgets (
  task_group text primary key,
  weekly_limit numeric(30, 12) not null check (weekly_limit >= 0),
  note text not null default '',
  updated_at timestamptz not null default now()
);
alter table public.oa_task_budgets enable row level security;
revoke all on table public.oa_task_budgets from public, anon, authenticated;
grant all on table public.oa_task_budgets to service_role;

-- $20 for 7 days is a starting value suggested by the coordinator, not set by the founder: change this row to change it.
insert into public.oa_task_budgets (task_group, weekly_limit, note)
values ('people', 20, 'Starting value; rewards of people tasks approved in the last 7 days must stay under it.')
on conflict (task_group) do nothing;

update public.oa_tasks set is_active = false
where id in ('d2a0c0de-0000-4000-8000-000000000012', 'd2a0c0de-0000-4000-8000-000000000013');

insert into public.oa_tasks (id, title, body, audience, schedule, min_level, core_reward, wallet_reward, needs_review, sort_order, auto_check, task_group) values
('d2a0c0de-0000-4000-8000-000000000031',
 '{"ru": "Ролик или пост о своём результате", "en": "A video or post about your result"}',
 '{"ru": "Расскажи своими словами, что у тебя получилось в OA: желание, задание, первая продажа. Опубликуй со своего аккаунта в TikTok, X, YouTube или в публичном канале Telegram и добавь в подпись свой код OA и ссылку-приглашение. Пост за награду отметь как рекламу (в TikTok переключатель «Брендированный контент», в других сетях #реклама), без обещаний дохода. Вставь ссылку на пост, проверим сами. Один пост в неделю.", "en": "Tell in your own words what worked for you in OA: a wish, a task, a first sale. Post it from your own TikTok, X, YouTube or public Telegram channel and put your OA code and invite link in the caption. Mark a rewarded post as an ad (the Branded content switch on TikTok, #ad elsewhere), with no income promises. Paste the post link and we check it ourselves. One post a week."}',
 'open', 'weekly', 0, 0.5, 0, false, 200, 'social_post', 'people'),
('d2a0c0de-0000-4000-8000-000000000032',
 '{"ru": "Приведи человека до первого задания", "en": "Bring someone to their first task"}',
 '{"ru": "Позови знакомого по своей ссылке и помоги ему сделать первое задание. Награду за каждого такого человека платит программа приглашений, отдельно за эту задачу не платим. Нажми «Проверить», когда друг сделал первое задание.", "en": "Invite someone you know with your link and help them do a first task. The invite program pays for each such person, so this task pays nothing extra. Tap Check once your friend has done a first task."}',
 'open', 'weekly', 0, 0, 0, false, 210, 'referral_active', 'people'),
('d2a0c0de-0000-4000-8000-000000000033',
 '{"ru": "Познакомь OA с автором или сообществом", "en": "Introduce OA to a creator or community"}',
 '{"ru": "Расскажи об OA автору канала или ведущему сообщества, которого знаешь, и пришли ссылку на его ответ (пост, комментарий или скриншот по ссылке). Засчитаем, если человек ответил по делу: интересно, попробует, зовёт поговорить. Проверка в ежедневном отчёте, обычно за сутки.", "en": "Tell a channel author or community host you know about OA and send a link to their reply (a post, a comment or a screenshot link). It counts when they answer to the point: interested, will try, invites a talk. Checked in the daily report, usually within a day."}',
 'open', 'weekly', 0, 1, 0, true, 220, null, 'people'),
('d2a0c0de-0000-4000-8000-000000000034',
 '{"ru": "Живой вопрос, где нужна помощь", "en": "A live question where help is needed"}',
 '{"ru": "Найди в открытом чате, на форуме или в комментариях свежий вопрос человека, с которым OA может помочь (подработка, желание, своё дело), и пришли ссылку и строчку, чем помочь. Отвечать за награду не нужно. Засчитаем вопрос не старше 7 дней, который ещё никто не присылал. Проверка в ежедневном отчёте.", "en": "Find a fresh question in an open chat, forum or comments from someone OA can help (side income, a wish, own business) and send the link and a line on how to help. No need to answer it for the reward. A question up to 7 days old that nobody sent before counts. Checked in the daily report."}',
 'open', 'weekly', 0, 0.5, 0, true, 230, null, 'people')
on conflict (id) do nothing;

commit;
