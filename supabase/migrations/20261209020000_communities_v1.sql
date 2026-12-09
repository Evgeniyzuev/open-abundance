-- Communities v1: the open projects become Reddit-like communities (/c/<slug>).
-- 1) Clearer titles and short descriptions for the 4 projects, 3 new communities, more starter tasks.
-- 2) community_posts links a feed post to a community with a flair (question / idea / help / done).
-- 3) Joining is one tap now: pending applications become members.
-- The longer mission, values and facts live in lib/communities.ts.

insert into public.projects (
  id, title, description, instructions, requirements, category, level, max_participants, current_participants, owner_name, image_url, priority
) values
(
  '9b0f4180-3c42-4a4f-8f52-9a2d9adf1001',
  '{"en": "Independent Verifiable Voting", "ru": "Независимое проверяемое голосование"}'::jsonb,
  '{"en": "Decisions nobody can secretly fake or capture through the agenda.", "ru": "Решения, которые нельзя тайно подделать или захватить через повестку."}'::jsonb,
  '{"en": "Propose questions for votes inside the community, find and compare verifiable systems, test them and explain them in plain words.", "ru": "Предлагайте вопросы для голосований внутри сообщества, ищите и сравнивайте проверяемые системы, тестируйте, объясняйте людям простыми словами."}'::jsonb,
  '{"en": "Interest in fair decisions, transparency and civic technology.", "ru": "Интерес к честным решениям, прозрачности и гражданским технологиям."}'::jsonb,
  'governance', 1, 0, 0, 'Open Abundance', null, 100
),
(
  '9b0f4180-3c42-4a4f-8f52-9a2d9adf1002',
  '{"en": "Personal Sovereignty", "ru": "Суверенитет личности"}'::jsonb,
  '{"en": "Your keys, data, skills, money and connections belong to you, and you can leave with them.", "ru": "Твои ключи, данные, навыки, деньги и связи принадлежат тебе, и ты можешь уйти вместе с ними."}'::jsonb,
  '{"en": "Share simple tools and habits: backup channels, key storage, privacy, skills for direct exchange.", "ru": "Делитесь простыми инструментами и привычками: запасные каналы связи, хранение ключей, приватность, навыки для прямого обмена."}'::jsonb,
  '{"en": "Wanting to depend more on your own choices and people than on platforms.", "ru": "Желание больше зависеть от своих решений и своих людей, чем от платформ."}'::jsonb,
  'self_development', 1, 0, 0, 'Open Abundance', null, 90
),
(
  '9b0f4180-3c42-4a4f-8f52-9a2d9adf1003',
  '{"en": "Neighbors and Mutual Aid", "ru": "Соседи и взаимопомощь"}'::jsonb,
  '{"en": "One proven improvement near you every week.", "ru": "Каждую неделю одно доказанное улучшение рядом с тобой."}'::jsonb,
  '{"en": "Give away and lend what sits idle, help newcomers, make one visible improvement a week and show it with a «Done» post.", "ru": "Отдавайте и одалживайте то, что простаивает, помогайте новичкам, делайте одно видимое улучшение в неделю и показывайте результат постом «Сделано»."}'::jsonb,
  '{"en": "Willingness to do one useful deed and show the result.", "ru": "Готовность сделать одно полезное дело и показать результат."}'::jsonb,
  'public_good', 1, 0, 0, 'Open Abundance', null, 80
),
(
  '9b0f4180-3c42-4a4f-8f52-9a2d9adf1004',
  '{"en": "From Fear of Job Loss to Ownership", "ru": "От страха потерять работу к владению"}'::jsonb,
  '{"en": "AI takes jobs, not needs. We move from wages to co-ownership.", "ru": "ИИ забирает работу, но не потребности. Переходим от зарплаты к совладению."}'::jsonb,
  '{"en": "Share what AI already does for you, try your own workshop in the Market, study cooperatives and co-ownership models.", "ru": "Делитесь, что ИИ уже делает за вас, пробуйте свою мастерскую в Маркете, разбирайте кооперативы и модели совладения."}'::jsonb,
  '{"en": "Interest in AI, work, ownership and practical transition paths.", "ru": "Интерес к ИИ, труду, владению и практическим путям перехода."}'::jsonb,
  'future_of_work', 1, 0, 0, 'Open Abundance', null, 70
),
(
  '9b0f4180-3c42-4a4f-8f52-9a2d9adf1005',
  '{"en": "Debt and Expensive Credit", "ru": "Долги и дорогой кредит"}'::jsonb,
  '{"en": "Being poor is expensive. We learn to borrow without interest and clear debts together.", "ru": "Бедным жить дороже. Учимся занимать без процентов и гасить долги вместе."}'::jsonb,
  '{"en": "Review your debts without shame, try interest-free purchases backed by Core income, propose rules for a shared mutual-aid fund.", "ru": "Разбирайте свои долги без стыда, пробуйте беспроцентные покупки под доход Core, предлагайте правила общей кассы взаимопомощи."}'::jsonb,
  '{"en": "Wanting to escape expensive debt and help others do the same.", "ru": "Желание выбраться из дорогих долгов и помочь другим."}'::jsonb,
  'economy', 1, 0, 0, 'Open Abundance', null, 65
),
(
  '9b0f4180-3c42-4a4f-8f52-9a2d9adf1006',
  '{"en": "Affordable Housing", "ru": "Жильё по карману"}'::jsonb,
  '{"en": "Rent eats half of income. We look for ways to live cheaper together.", "ru": "Аренда съедает половину дохода. Ищем, как жить дешевле вместе."}'::jsonb,
  '{"en": "Find housemates and home swaps, pool purchases for the home, study housing cooperatives.", "ru": "Ищите соседей и обмен жильём, собирайте общие закупки для дома, разбирайте жилищные кооперативы."}'::jsonb,
  '{"en": "Interest in affordable housing and living near your people.", "ru": "Интерес к доступному жилью и жизни рядом со своими людьми."}'::jsonb,
  'housing', 1, 0, 0, 'Open Abundance', null, 60
),
(
  '9b0f4180-3c42-4a4f-8f52-9a2d9adf1007',
  '{"en": "Fewer Middlemen", "ru": "Без лишних посредников"}'::jsonb,
  '{"en": "Taxi apps, marketplaces and delivery take 20–30%. We buy and sell directly.", "ru": "Такси, маркетплейсы и доставка берут 20–30%. Покупаем и продаём напрямую."}'::jsonb,
  '{"en": "Count what you pay middlemen, move deals to the Market, find platform cooperatives near you.", "ru": "Посчитайте, сколько отдаёте посредникам, переносите сделки в Маркет, ищите платформенные кооперативы рядом."}'::jsonb,
  '{"en": "Wanting to pay the person who did the work.", "ru": "Желание платить тому, кто сделал работу."}'::jsonb,
  'market', 1, 0, 0, 'Open Abundance', null, 55
)
on conflict (id) do update
set
  title = excluded.title,
  description = excluded.description,
  instructions = excluded.instructions,
  requirements = excluded.requirements,
  category = excluded.category,
  priority = excluded.priority,
  is_active = true,
  updated_at = now();

insert into public.project_tasks (
  id, project_id, title, description, reward_label, difficulty_level, verification_type, sort_order
) values
(
  '6f9da5a8-0a9a-4f21-85c8-5d9fe5c71101',
  '9b0f4180-3c42-4a4f-8f52-9a2d9adf1001',
  '{"en": "First community vote", "ru": "Первое голосование сообщества"}'::jsonb,
  '{"en": "Post a question with answer options in the community feed (flair «Idea») and gather opinions.", "ru": "Предложите в ленте сообщества вопрос с вариантами ответа (метка «Идея») и соберите мнения."}'::jsonb,
  '{"en": "+1 core after review", "ru": "+1 ядро после проверки"}'::jsonb,
  1, 'community', 20
),
(
  '6f9da5a8-0a9a-4f21-85c8-5d9fe5c71102',
  '9b0f4180-3c42-4a4f-8f52-9a2d9adf1001',
  '{"en": "Signature rule", "ru": "Правило подписей"}'::jsonb,
  '{"en": "Propose how many signatures a question needs to go to a vote by itself, and why.", "ru": "Предложите, сколько подписей нужно, чтобы вопрос сам вышел на голосование, и почему."}'::jsonb,
  '{"en": "+1 core after review", "ru": "+1 ядро после проверки"}'::jsonb,
  1, 'community', 30
),
(
  '6f9da5a8-0a9a-4f21-85c8-5d9fe5c71103',
  '9b0f4180-3c42-4a4f-8f52-9a2d9adf1002',
  '{"en": "Backup exit", "ru": "Запасной выход"}'::jsonb,
  '{"en": "Set up a second channel with people close to you and back up keys or passwords somewhere safe. Share what you did, without secrets.", "ru": "Заведите второй канал связи с близкими и сохраните копию ключей или паролей в надёжном месте. Расскажите, что сделали, без секретов."}'::jsonb,
  '{"en": "+1 core after review", "ru": "+1 ядро после проверки"}'::jsonb,
  1, 'community', 20
),
(
  '6f9da5a8-0a9a-4f21-85c8-5d9fe5c71104',
  '9b0f4180-3c42-4a4f-8f52-9a2d9adf1002',
  '{"en": "What I can do", "ru": "Что я умею"}'::jsonb,
  '{"en": "List 3 skills you''re ready to trade directly and one thing you''d like in return.", "ru": "Опишите 3 навыка, которые готовы обменять напрямую, и одну вещь, которую хотите получить взамен."}'::jsonb,
  '{"en": "+1 core after review", "ru": "+1 ядро после проверки"}'::jsonb,
  1, 'community', 30
),
(
  '6f9da5a8-0a9a-4f21-85c8-5d9fe5c71105',
  '9b0f4180-3c42-4a4f-8f52-9a2d9adf1003',
  '{"en": "Give or lend a thing", "ru": "Отдай или одолжи вещь"}'::jsonb,
  '{"en": "Add a thing to «What sits idle» or give it to a neighbour and show it with a «Done» post.", "ru": "Добавьте вещь в «Что у меня простаивает» или отдайте её соседу и покажите постом «Сделано»."}'::jsonb,
  '{"en": "+1 core after review", "ru": "+1 ядро после проверки"}'::jsonb,
  1, 'community', 20
),
(
  '6f9da5a8-0a9a-4f21-85c8-5d9fe5c71106',
  '9b0f4180-3c42-4a4f-8f52-9a2d9adf1003',
  '{"en": "Help a newcomer", "ru": "Помоги новичку"}'::jsonb,
  '{"en": "Answer a newcomer''s question or help them complete a first task.", "ru": "Ответьте на вопрос новичка или помогите ему сделать первое задание."}'::jsonb,
  '{"en": "+1 core after review", "ru": "+1 ядро после проверки"}'::jsonb,
  1, 'community', 30
),
(
  '6f9da5a8-0a9a-4f21-85c8-5d9fe5c71107',
  '9b0f4180-3c42-4a4f-8f52-9a2d9adf1004',
  '{"en": "AI did it for me", "ru": "ИИ сделал за меня"}'::jsonb,
  '{"en": "Describe one task AI already did for you and how much time it saved.", "ru": "Расскажите об одной задаче, которую ИИ уже сделал за вас, и сколько времени это сэкономило."}'::jsonb,
  '{"en": "+1 core after review", "ru": "+1 ядро после проверки"}'::jsonb,
  1, 'community', 20
),
(
  '6f9da5a8-0a9a-4f21-85c8-5d9fe5c71108',
  '9b0f4180-3c42-4a4f-8f52-9a2d9adf1004',
  '{"en": "First sale in the Market", "ru": "Первая продажа в Маркете"}'::jsonb,
  '{"en": "List a service or product in the Market and tell the community how it went.", "ru": "Выставьте услугу или товар в Маркете и расскажите в сообществе, что получилось."}'::jsonb,
  '{"en": "+1 core after review", "ru": "+1 ядро после проверки"}'::jsonb,
  1, 'community', 30
),
(
  '6f9da5a8-0a9a-4f21-85c8-5d9fe5c71109',
  '9b0f4180-3c42-4a4f-8f52-9a2d9adf1005',
  '{"en": "My debt map", "ru": "Карта моих долгов"}'::jsonb,
  '{"en": "List your debts with rates for yourself and ask the community which to repay first. Amounts are optional.", "ru": "Выпишите для себя долги со ставками, а в сообществе спросите, какой гасить первым. Суммы показывать не обязательно."}'::jsonb,
  '{"en": "+1 core after review", "ru": "+1 ядро после проверки"}'::jsonb,
  1, 'community', 10
),
(
  '6f9da5a8-0a9a-4f21-85c8-5d9fe5c71110',
  '9b0f4180-3c42-4a4f-8f52-9a2d9adf1005',
  '{"en": "Interest-free", "ru": "Без процентов"}'::jsonb,
  '{"en": "Make one needed purchase inside Open Abundance with «Take and buy» instead of a loan.", "ru": "Сделайте одну нужную покупку внутри Open Abundance через «Взять и купить» вместо кредита."}'::jsonb,
  '{"en": "+1 core after review", "ru": "+1 ядро после проверки"}'::jsonb,
  1, 'community', 20
),
(
  '6f9da5a8-0a9a-4f21-85c8-5d9fe5c71111',
  '9b0f4180-3c42-4a4f-8f52-9a2d9adf1005',
  '{"en": "Shared fund rules", "ru": "Правила общей кассы"}'::jsonb,
  '{"en": "Propose how a mutual-aid fund could work: who pays in, who receives and when.", "ru": "Предложите, как могла бы работать касса взаимопомощи: кто вносит, кто и когда получает."}'::jsonb,
  '{"en": "+1 core after review", "ru": "+1 ядро после проверки"}'::jsonb,
  1, 'community', 30
),
(
  '6f9da5a8-0a9a-4f21-85c8-5d9fe5c71112',
  '9b0f4180-3c42-4a4f-8f52-9a2d9adf1006',
  '{"en": "What my home costs", "ru": "Сколько стоит мой дом"}'::jsonb,
  '{"en": "Work out what share of income housing takes and share the percentage.", "ru": "Посчитайте, какую долю дохода забирает жильё, и поделитесь процентом."}'::jsonb,
  '{"en": "+1 core after review", "ru": "+1 ядро после проверки"}'::jsonb,
  1, 'community', 10
),
(
  '6f9da5a8-0a9a-4f21-85c8-5d9fe5c71113',
  '9b0f4180-3c42-4a4f-8f52-9a2d9adf1006',
  '{"en": "Housemate or swap", "ru": "Сосед или обмен"}'::jsonb,
  '{"en": "Find one shared-rent or home-swap option and describe it in the feed.", "ru": "Найдите один вариант совместной аренды или обмена жильём и опишите его в ленте."}'::jsonb,
  '{"en": "+1 core after review", "ru": "+1 ядро после проверки"}'::jsonb,
  1, 'community', 20
),
(
  '6f9da5a8-0a9a-4f21-85c8-5d9fe5c71114',
  '9b0f4180-3c42-4a4f-8f52-9a2d9adf1006',
  '{"en": "Pooled home purchase", "ru": "Общая покупка для дома"}'::jsonb,
  '{"en": "Propose a home item that''s cheaper bought together and gather people.", "ru": "Предложите вещь для дома, которую выгоднее купить вместе, и соберите желающих."}'::jsonb,
  '{"en": "+1 core after review", "ru": "+1 ядро после проверки"}'::jsonb,
  1, 'community', 30
),
(
  '6f9da5a8-0a9a-4f21-85c8-5d9fe5c71115',
  '9b0f4180-3c42-4a4f-8f52-9a2d9adf1007',
  '{"en": "What I pay middlemen", "ru": "Сколько я отдаю посредникам"}'::jsonb,
  '{"en": "Add up a month of taxi, delivery and marketplace fees and share the total.", "ru": "Посчитайте комиссии такси, доставки и маркетплейсов за месяц и поделитесь итогом."}'::jsonb,
  '{"en": "+1 core after review", "ru": "+1 ядро после проверки"}'::jsonb,
  1, 'community', 10
),
(
  '6f9da5a8-0a9a-4f21-85c8-5d9fe5c71116',
  '9b0f4180-3c42-4a4f-8f52-9a2d9adf1007',
  '{"en": "First listing", "ru": "Первое объявление"}'::jsonb,
  '{"en": "List in the Market something you usually sell through a middleman.", "ru": "Выставьте в Маркете то, что обычно продаёте через посредника."}'::jsonb,
  '{"en": "+1 core after review", "ru": "+1 ядро после проверки"}'::jsonb,
  1, 'community', 20
),
(
  '6f9da5a8-0a9a-4f21-85c8-5d9fe5c71117',
  '9b0f4180-3c42-4a4f-8f52-9a2d9adf1007',
  '{"en": "Co-op near you", "ru": "Кооператив рядом"}'::jsonb,
  '{"en": "Find a platform cooperative or direct-from-producer buying in your city and tell about it.", "ru": "Найдите платформенный кооператив или прямую закупку у производителя в своём городе и расскажите о нём."}'::jsonb,
  '{"en": "+1 core after review", "ru": "+1 ядро после проверки"}'::jsonb,
  1, 'community', 30
)
on conflict (id) do update
set
  title = excluded.title,
  description = excluded.description,
  reward_label = excluded.reward_label,
  sort_order = excluded.sort_order,
  is_active = true;

create table if not exists public.community_posts (
  post_id uuid primary key references public.feed_posts(id) on delete cascade,
  project_id uuid not null references public.projects(id) on delete cascade,
  flair text not null default 'question' check (flair in ('question', 'idea', 'help', 'done')),
  created_at timestamptz not null default now()
);

create index if not exists idx_community_posts_project_created
on public.community_posts (project_id, created_at desc);

alter table public.community_posts enable row level security;

-- Which community a public post belongs to is public; writes go through the server (service role).
drop policy if exists "Everyone can view community posts" on public.community_posts;
create policy "Everyone can view community posts"
on public.community_posts
for select
using (true);

update public.project_applications
set status = 'approved', updated_at = now()
where status = 'pending';
