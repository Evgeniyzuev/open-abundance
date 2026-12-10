-- «Карта желаний» (Evgen, 2026-12-10): the dream feed as a series of quests. Round 1 is the first quest
-- (first_step_motive); rounds 2-5 are their own quests, one a day, each +$1 Core and the wish map as it stands.
-- The feed records proof dream_round_done (POST /api/challenges/progress); the check route pays the reward.
insert into public.challenges (
  id, title, description, instructions, requirements, category,
  difficulty_level, duration_days, verification_type, verification_logic,
  sort_order, action_view, core_reward_amount, wallet_reward_amount, is_active, prerequisite_challenge_id
) values
(
  '0a5e7f10-1c2d-4e3f-8a4b-5c6d7e8f9d02',
  '{"ru":"Карта желаний · Ближе к тебе","en":"Wish map · Closer to you"}'::jsonb,
  '{"ru":"Второй раунд ленты мечты: новые желания рядом с теми, что ты уже выбрал(а). В конце награда и твоя карта желаний.","en":"Round two of the dream feed: new wishes next to the ones you already picked. A reward and your wish map at the end."}'::jsonb,
  '{"ru":"1. Нажми «Открыть ленту».\n2. Собери 3 желания: вправо «хочу», влево «не моё».\n3. Нажми «Сохранить и забрать награду».","en":"1. Tap Open the feed.\n2. Collect 3 wishes: right is I want it, left is not mine.\n3. Tap Save and take the reward."}'::jsonb,
  '{"ru":"Раунд пройден в ленте.","en":"The round is finished in the feed."}'::jsonb,
  'growth', 1, null, 'auto', 'dream_round_2', 31, null, 1, 0, true, '0a5e7f10-1c2d-4e3f-8a4b-5c6d7e8f9a01'
),
(
  '0a5e7f10-1c2d-4e3f-8a4b-5c6d7e8f9d03',
  '{"ru":"Карта желаний · Уточняем","en":"Wish map · Getting specific"}'::jsonb,
  '{"ru":"Третий раунд: твои мечты в конкретных вариантах. Так из мечты получается цель.","en":"Round three: your dreams as concrete options. This is how a dream becomes a goal."}'::jsonb,
  '{"ru":"1. Нажми «Открыть ленту».\n2. Выбери 3 варианта, которые ближе всего.\n3. Нажми «Сохранить и забрать награду».","en":"1. Tap Open the feed.\n2. Pick the 3 options closest to you.\n3. Tap Save and take the reward."}'::jsonb,
  '{"ru":"Раунд пройден в ленте.","en":"The round is finished in the feed."}'::jsonb,
  'growth', 1, null, 'auto', 'dream_round_3', 32, null, 1, 0, true, '0a5e7f10-1c2d-4e3f-8a4b-5c6d7e8f9d02'
),
(
  '0a5e7f10-1c2d-4e3f-8a4b-5c6d7e8f9d04',
  '{"ru":"Карта желаний · Маленькие радости","en":"Wish map · Small joys"}'::jsonb,
  '{"ru":"Четвёртый раунд: то, что можно уже на этой неделе. Быстрые победы тоже считаются.","en":"Round four: things you can have this week. Quick wins count too."}'::jsonb,
  '{"ru":"1. Нажми «Открыть ленту».\n2. Собери 3 радости.\n3. Нажми «Сохранить и забрать награду».","en":"1. Tap Open the feed.\n2. Collect 3 joys.\n3. Tap Save and take the reward."}'::jsonb,
  '{"ru":"Раунд пройден в ленте.","en":"The round is finished in the feed."}'::jsonb,
  'growth', 1, null, 'auto', 'dream_round_4', 33, null, 1, 0, true, '0a5e7f10-1c2d-4e3f-8a4b-5c6d7e8f9d03'
),
(
  '0a5e7f10-1c2d-4e3f-8a4b-5c6d7e8f9d05',
  '{"ru":"Карта желаний · С людьми","en":"Wish map · With people"}'::jsonb,
  '{"ru":"Пятый раунд: желания, которые легче и веселее исполнять вместе.","en":"Round five: wishes that are easier and more fun together."}'::jsonb,
  '{"ru":"1. Нажми «Открыть ленту».\n2. Собери 3 желания.\n3. Нажми «Сохранить и забрать награду».","en":"1. Tap Open the feed.\n2. Collect 3 wishes.\n3. Tap Save and take the reward."}'::jsonb,
  '{"ru":"Раунд пройден в ленте.","en":"The round is finished in the feed."}'::jsonb,
  'growth', 1, null, 'auto', 'dream_round_5', 34, null, 1, 0, true, '0a5e7f10-1c2d-4e3f-8a4b-5c6d7e8f9d04'
)
on conflict (id) do nothing;
