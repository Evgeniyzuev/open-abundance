-- Track «Первые шаги в крипте» (founder 2026-12-02, docs/COORDINATION_LAYER_PLAN.md): most people do not use crypto;
-- OA helps make it a habit. Four side steps, each read from facts (Wallet ledger and withdrawals), each with a small
-- Wallet reward, once per person. Services in the texts are third-party examples, not checked or recommended by OA.
--
--   1 first withdrawal to your own wallet   2 send Wallet to a friend   3 top up a card or QR payment service
--   4 top up Wallet with crypto
begin;

insert into public.challenges (
  id, title, description, instructions, requirements, category,
  difficulty_level, duration_days, verification_type, verification_logic,
  sort_order, track_key, track_step, prerequisite_challenge_id,
  action_view, core_reward_amount, wallet_reward_amount, is_active
) values
(
  'c7a0f1e2-0b1c-4d2e-9f30-1202612020a1',
  '{"ru": "Свой кошелёк и первый вывод", "en": "Your own wallet and first withdrawal"}'::jsonb,
  '{"ru": "Заведи криптокошелёк и выведи на него любую сумму из Wallet. Награда +$0.5 в Wallet.", "en": "Get a crypto wallet and withdraw any amount from Wallet to it. Reward +$0.5 to Wallet."}'::jsonb,
  '{"ru": "Урок: криптокошелёк — это твой личный счёт, доступ к которому есть только у тебя. Секретную фразу из 24 слов запиши на бумагу и никому не показывай, даже нам.\n1. Открой кошелёк Walt в Telegram или установи Tonkeeper.\n2. Скопируй свой адрес в сети TON.\n3. В Запасе → Wallet нажми «Вывести», выбери TON или USDT в сети TON и вставь адрес. Без «Я не робот» первый вывод от $1.\n4. Когда вывод отправлен, нажми «Проверить выполнение».", "en": "Lesson: a crypto wallet is your personal account that only you can access. Write the 24-word secret phrase on paper and never show it to anyone, us included.\n1. Open the Walt wallet in Telegram or install Tonkeeper.\n2. Copy your address on the TON network.\n3. In Backpack → Wallet tap Withdraw, choose TON or USDT on TON and paste the address. Without «I''m not a robot» the first withdrawal starts at $1.\n4. Once the withdrawal is sent, press Check completion."}'::jsonb,
  '{"ru": "Есть вывод из Wallet на криптокошелёк.", "en": "A withdrawal from Wallet to a crypto wallet."}'::jsonb,
  'finance', 1, 30, 'auto', 'crypto_first_withdrawal',
  61, 'crypto', 1, null, 'wallet.wallet', 0, 0.5, true
),
(
  'c7a0f1e2-0b1c-4d2e-9f30-1202612020a2',
  '{"ru": "Перевод другу", "en": "Send to a friend"}'::jsonb,
  '{"ru": "Отправь любую сумму Wallet другому участнику. Награда +$0.5 в Wallet.", "en": "Send any Wallet amount to another participant. Reward +$0.5 to Wallet."}'::jsonb,
  '{"ru": "Урок: внутри Open Abundance перевод мгновенный и без комиссии сети. Так удобно делить счёт, скидываться на подарок или платить за помощь.\n1. Открой Запас → Wallet → «Перевести».\n2. Выбери участника и отправь любую сумму, хоть $0.1.\n3. Нажми «Проверить выполнение».", "en": "Lesson: inside Open Abundance a transfer is instant and has no network fee. It is handy for splitting a bill, chipping in for a gift or paying for help.\n1. Open Backpack → Wallet → Transfer.\n2. Pick a participant and send any amount, even $0.1.\n3. Press Check completion."}'::jsonb,
  '{"ru": "Есть перевод Wallet другому участнику.", "en": "A Wallet transfer to another participant."}'::jsonb,
  'finance', 1, 30, 'auto', 'crypto_friend_transfer',
  62, 'crypto', 2, null, 'wallet.wallet', 0, 0.5, true
),
(
  'c7a0f1e2-0b1c-4d2e-9f30-1202612020a3',
  '{"ru": "Плати криптой в магазине", "en": "Pay with crypto in a shop"}'::jsonb,
  '{"ru": "Пополни из Wallet карту или сервис оплаты по QR и заплати им за покупку. Награда +$1 в Wallet.", "en": "Top up a card or a QR payment service from Wallet and pay for a purchase with it. Reward +$1 to Wallet."}'::jsonb,
  '{"ru": "Урок: крипту можно тратить в обычных магазинах через посредника. Сервис берёт USDT или TON, а магазин получает обычные деньги.\nПримеры сторонних сервисов (мы их не проверяли, условия и доступность меняются, начни с маленькой суммы):\n• Оплата по QR на кассе: QRypto Turtle (бот в Telegram), Antarctic Wallet.\n• Карты, которые пополняются криптой: Cryptomus Card, BFinance (бот в Telegram), Antarctic Wallet.\nПодробнее: open-abundance.vercel.app/guide/kak-potratit-kriptu-v-magazinah\n1. Открой сервис и найди адрес пополнения в сети TON (TON или USDT).\n2. Выведи на этот адрес сумму покупки из Wallet. Проверь сеть и мемо, если сервис его просит.\n3. Оплати покупку и нажми «Проверить выполнение».", "en": "Lesson: you can spend crypto in ordinary shops through a middleman. The service takes USDT or TON and the shop gets ordinary money.\nExamples of third-party services (not checked by us; terms and availability change, start with a small amount):\n• QR payment at the till: QRypto Turtle (Telegram bot), Antarctic Wallet.\n• Cards topped up with crypto: Cryptomus Card, BFinance (Telegram bot), Antarctic Wallet.\nMore: open-abundance.vercel.app/en/guide/how-to-spend-crypto-in-shops\n1. Open the service and find its top-up address on TON (TON or USDT).\n2. Withdraw the purchase amount from Wallet to that address. Check the network and the memo if the service asks for one.\n3. Pay for your purchase and press Check completion."}'::jsonb,
  '{"ru": "Есть вывод на второй адрес, отличный от адреса первого вывода.", "en": "A withdrawal to a second address, different from your first withdrawal address."}'::jsonb,
  'finance', 2, 30, 'auto', 'crypto_pay_service',
  63, 'crypto', 3, null, 'wallet.wallet', 0, 1, true
),
(
  'c7a0f1e2-0b1c-4d2e-9f30-1202612020a4',
  '{"ru": "Пополни Wallet криптой", "en": "Top up Wallet with crypto"}'::jsonb,
  '{"ru": "Пополни Wallet с криптокошелька любой суммой. Награда +$0.5 в Wallet.", "en": "Top up Wallet from your crypto wallet with any amount. Reward +$0.5 to Wallet."}'::jsonb,
  '{"ru": "Урок: круг замыкается. Деньги приходят в Wallet, ты тратишь их внутри или выводишь, а когда нужно, пополняешь снова за минуту.\n1. Открой Запас → Wallet → «Пополнить».\n2. Выбери TON или USDT в сети TON и оплати из своего кошелька через TON Connect.\n3. Когда пополнение зачислено, нажми «Проверить выполнение».", "en": "Lesson: the circle closes. Money comes to Wallet, you spend it inside or withdraw it, and when needed you top up again in a minute.\n1. Open Backpack → Wallet → Top up.\n2. Choose TON or USDT on TON and pay from your wallet with TON Connect.\n3. Once the top-up is credited, press Check completion."}'::jsonb,
  '{"ru": "Есть пополнение Wallet криптой.", "en": "A crypto top-up of Wallet."}'::jsonb,
  'finance', 1, 30, 'auto', 'crypto_first_deposit',
  64, 'crypto', 4, null, 'wallet.wallet', 0, 0.5, true
)
on conflict (id) do nothing;

commit;
