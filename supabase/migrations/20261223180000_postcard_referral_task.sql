-- «Открытка близкому» (CONTENT-001, docs/CONTENT_ON_DEMAND_PLAN.md): make a free postcard in Market → «Сделает ИИ» and
-- send it to someone close. The card carries a QR of the sender's invite link (utm_source=postcard); the task counts
-- automatically when a new person registers through it after the task was taken (check route, logic postcard_referral).
-- Evgen's rule (2026-12-21): new system tasks only if auto-checked and growing the system; reward $0.5 Core.
insert into public.challenges (
  id, title, description, instructions, requirements, category,
  difficulty_level, duration_days, verification_type, verification_logic,
  sort_order, action_view, core_reward_amount, wallet_reward_amount, is_active, prerequisite_challenge_id
) values (
  '6f1c2a4e-8d3b-4c5a-9e7f-0a1b2c3d4e51',
  '{"ru":"Открытка близкому","en":"A postcard for someone close"}'::jsonb,
  '{"ru":"Сделай бесплатную открытку от ИИ и отправь её тому, кому хочешь сказать тёплые слова. На открытке есть твой QR: если человек по нему придёт в OA, задание засчитается.","en":"Make a free AI postcard and send it to someone you want to say warm words to. The card has your QR: when that person joins OA through it, the task counts."}'::jsonb,
  '{"ru":"1. Нажми «Открыть раздел»: Маркет → «Сделает ИИ» → «Открытка».\n2. Впиши имя, выбери повод и стиль.\n3. Нажми «Отправить» и выбери, кому.\n4. Когда человек зарегистрируется по QR с открытки, нажми «Проверить».","en":"1. Tap Open section: Market → Made by AI → Postcard.\n2. Enter a name, pick the occasion and style.\n3. Tap Send and choose who gets it.\n4. When the person signs up through the QR on the card, tap Check."}'::jsonb,
  '{"ru":"Новый человек зарегистрировался по QR с твоей открытки после того, как ты взял(а) задание.","en":"A new person signed up through the QR on your postcard after you took the task."}'::jsonb,
  'growth', 1, null, 'auto', 'postcard_referral', 45, 'wallet.market', 0.5, 0, true, null
)
on conflict (id) do nothing;
