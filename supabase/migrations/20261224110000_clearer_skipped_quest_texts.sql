-- Growth loop GL-002 (docs/GROWTH_LOOP.md): the three quests skipped most often as «непонятно» in the week to 24.12.2026
-- («Добери дневную цель Core» 5, «Первый пост» 4, «Сила Core» 3). Only the title, description and steps change: what to
-- do, how long it takes, what you get. Rewards, verification and order stay as they are.
begin;

update public.challenges set
  title = '{"ru": "Цель дня: набери свою сумму Core", "en": "Daily goal: reach your Core amount"}'::jsonb,
  description = '{"ru": "Сделай сегодня 1–2 задания с наградой Core или пополни Core из Wallet, пока сумма за день не дойдёт до твоей цели дня. Проверка займёт минуту.", "en": "Today, do 1–2 tasks with a Core reward or top up Core from Wallet until the day''s total reaches your daily goal. Checking takes a minute."}'::jsonb,
  instructions = '{"ru": "1. Выполни задания с наградой Core или пополни Core из Wallet.\n2. Когда сумма за сегодня дойдёт до цели дня, нажми «Проверить выполнение».", "en": "1. Complete tasks with a Core reward or top up Core from Wallet.\n2. When today''s total reaches your daily goal, press Check completion."}'::jsonb
where verification_logic = 'today_core_target_reached';

update public.challenges set
  title = '{"ru": "Первый пост: 2–3 строки о себе", "en": "First post: 2–3 lines about you"}'::jsonb,
  description = '{"ru": "Напиши в «Блоге» 2–3 строки: чего хочешь, что уже сделал(а) или что нашёл(ла). С твоим фото пост попадёт в общую ленту. Около 5 минут.", "en": "Write 2–3 lines in Blog: what you want, what you have done or what you found. With your own photo the post goes to the main feed. About 5 minutes."}'::jsonb
where verification_logic = 'first_post_published';

update public.challenges set
  description = '{"ru": "3 шага за 2 минуты: открой калькулятор с готовым примером, скажи, как тебе итог, и выбери, сколько Core добавлять в день. Это ориентир, а не обещание дохода.", "en": "3 steps, 2 minutes: open the calculator with a ready example, say how the result feels, and pick how much Core to add a day. A guide, not a promise of income."}'::jsonb
where verification_logic = 'calculate_time_to_goal';

commit;
