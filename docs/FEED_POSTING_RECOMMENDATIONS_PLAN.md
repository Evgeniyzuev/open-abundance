# Feed, Posting And Recommendations Plan

План описывает ленту, постинг, автопостинг, рекомендации и формат "Путь героя" в Abundance.

<a id="future-post"></a>
## «Будущее с ИИ» и первый пост, 16 декабря 2026

Входы из общей ленты, заданий 6 и 7, проектов, /why и статьи об изобилии. На /c/ai-future собраны две художественные истории ОА, ветка большого эссе и новые посты людей. У каждого поста есть постоянная ссылка /d/{id} для ответов и распространения. Идентификаторы прежних постов сохранены, поэтому у старых обсуждений остались их комментарии. Публикация короткой идеи не отправляет её на оценку за эссе.

Один [редактор](../components/CommunityPage.tsx) в двух вариантах. В задании сразу пишут текст и выбирают одну из четырёх иллюстраций ОА. В сообществе дополнительно выбирают метку и заголовок. Введённый текст и выбранная картинка остаются при ошибке до закрытия редактора. [Сервер](../app/api/communities/%5Bslug%5D/posts/route.ts) проверяет автора, принимает ключ картинки из списка и публикует запись после прикрепления картинки и привязки к сообществу. Подтверждение задания остаётся за обычной кнопкой проверки.

Для чтения до загрузки словаря и без JavaScript сервер сразу отдаёт [публичный HTML](../components/CommunityPreview.tsx) с каталогом, ссылками на ветки и текстом открытого поста. В нём нет самих комментариев, приватных публикаций и состояния аккаунта.

Проверить на первых добровольцах, сколько авторов получили за семь дней содержательный ответ другого человека и сколько продолжили разговор. Считать отдельно от редакционных историй и ответов ИИ. Сравнить с публикациями вне сообщества. При малом числе людей разобрать примеры с их согласия. Следующая гипотеза — добавить собственные рисунки, если готовые обложки начинают повторяться.

## От истории к первому шагу · предложение 2026-12-12

[Сравнение экранов](https://pub-9f979ee92cb84068b0e472feb3309f5e.r2.dev/design/feed/c9c0ea0401d4.jpg) · [Локальный прототип](feed-concepts.html). Открыть HTML из репозитория. Переключатель сравнивает варианты. Данные демонстрационные, состояние до перезагрузки. В продукте изменений пока нет.

Сейчас FeedPostGallery поддерживает сетку и вертикальный просмотр. FeedStoryRings открывает истории. Для связанной рекомендации addStoryWish в SocialApp сразу отправляет запрос и открывает путь желания. FeedQuestBridge ищет подходящее задание зрителя. Оно может отличаться от задания автора.

1. **P0. Человек и результат.** В основной ленте показать автора, кадр и одну живую фразу. Сохранить подписки, реакции, обсуждение и выбор сетки. Нажатие на автора открывает профиль, на историю — продолжение. ИИ, демо и подтверждённые результаты различать. Обычный пост без связанного желания или задания не получает кнопку повтора.
2. **P0. Решение зрителя.** «Хочу так же» открывает нижний лист с названием желания и первым доступным шагом. Закрытие ничего не записывает. Подтверждение использует существующий запрос, блокирует повторные нажатия и сохраняет место в ленте. Уже добавленное желание открывает свой шаг. При ошибке оставить лист с повтором. Чужие данные, обязательства и награды не копировать.
3. **P1. Серии.** Из колец открывать текущий эпизод с прогрессом, паузой, предыдущей и следующей сценой. Сохранять позицию. Для Марка и Алины показать пометку ИИ и дать выбор продолжить просмотр или попробовать действие. Без автоматического принятия задания.
4. **P1. Свой путь.** По запросу раскрыть опубликованные шаги автора. Отдельно показать подходящий квест зрителя с учётом доступа и активного задания. После проверки предложить поделиться результатом через черновик. Публикация только по решению пользователя.

Проверить возврат к исходному посту, повторное открытие и отсутствие дублей после сбоя сети. Сравнить долю зрителей, завершивших первый шаг за семь дней после просмотра связанной истории, и долю закрытий листа без сохранения.

## Идея

Лента Abundance - это соцсеть роста, где главный формат контента - личный путь конкретного человека, подтвержденный системой.

Пользователь делится:

- достижениями;
- целями;
- желаниями и мечтами;
- событиями;
- опытом;
- знаниями;
- инсайтами;
- эмоциями;
- впечатлениями от своего движения;
- ежедневной/недельной/месячной динамикой.

Ключевое отличие от обычных соцсетей: у автора есть системный контекст - уровень, Core, выполненные задания, доходы, публичные желания, история прогресса. Часть фактов подтверждена системой и не может быть подделана пользователем.

## Продуктовые принципы

1. Лента должна усиливать действие, а не уводить в бесконечный скроллинг.
2. Основной герой контента - конкретный человек и его путь.
3. Уровень автора - доказательство системного капитала и дохода внутри Abundance.
4. Автоматические факты и ручной рассказ живут вместе: система дает доказательства, человек добавляет смысл.
5. Пост должен легко превращаться в действие для читателя: подписаться, задать вопрос, скопировать желание, попроситься на обучение, принять похожий челлендж.
6. Динамика важнее единичного поста: день, 30 дней, 365 дней, было/стало, график, слайд-шоу.
7. Система не должна заставлять пользователя раскрывать лишнее: автор сам выбирает, какие собранные данные показать.
8. Решение 2026-10-13: лента не подгружается бесконечно — только порциями по явному выбору; её карточки входят в конечный «набор дня» с итогом сессии. Успех ленты — действия и помощь, а не время просмотра. См. [PRODUCT_VISION_LOW_LOAD_PLAN.md §5](PRODUCT_VISION_LOW_LOAD_PLAN.md#5-массовая-цель-и-ux-отдача-вместо-бесконечной-ленты).

## Основные форматы

### 1. Ручной пост

Похож на посты в Instagram/Facebook/Telegram:

- текст;
- картинки;
- слайды;
- короткое видео;
- ссылка на желание, челлендж, достижение или профиль;
- настройка видимости.

Использование:

- история дня;
- мысль/инсайт;
- опыт выполнения задания;
- эмоция после результата;
- обучающий пост;
- вопрос аудитории.

### 2. Короткое видео

Похоже на TikTok/Reels/Shorts, но вокруг прогресса:

- вертикальный формат;
- 15-90 секунд для MVP/ранней версии;
- подпись;
- системный бейдж автора: уровень, Core range или подтвержденный показатель;
- кнопки действий: подписаться, спросить, скопировать желание, принять челлендж.

MVP может не включать загрузку/транскодинг видео, но модель контента должна быть готова.

### 3. Слайды / карусель

Похоже на Instagram carousel:

- 1-10 слайдов;
- фото, скрин, карточка статистики, график, цитата;
- хорошо подходит для "как я сделал", "было/стало", "30 дней пути".

### 4. Системный автопост

Пост собирается из подтвержденных данных Abundance:

- уровень;
- Core;
- рост Core за период;
- Wallet-доходы;
- доход от заданий;
- общий доход;
- расходы;
- выполненные задания;
- streak/активность;
- время в системе;
- публичные желания;
- прогресс по желаниям;
- новые достижения;
- командные показатели, если автор хочет их показать;
- опубликованные инсайты/итоги.

Автор выбирает, какие блоки включить. Система создает единый формат карточки/поста, а пользователь может добавить текст, фото, видео, голос, комментарий или контекст.

### 5. Hero Journey / Путь героя

Серия системных постов превращается в историю:

- 30 дней как слайд-шоу;
- 365 дней как годовой фильм/альбом;
- было/стало;
- график роста Core;
- график доходов;
- карта желаний;
- список выполненных челленджей;
- ключевые инсайты;
- переломные точки;
- публичные цели на следующий период.

Это реалити-формат: читатели видят не только результат, но и процесс.

## UI-модель

### Лента

Мобильный first screen:

- верхний переключатель: `For You`, `Following`, `Team`, `Hero Paths`;
- быстрый composer;
- карточки постов;
- плавающая кнопка создания;
- фильтр формата: все, видео, слайды, автопосты, желания, знания.

Карточка поста:

- автор, аватар, уровень;
- бейдж системного подтверждения, если есть;
- медиа: изображение/карусель/видео/стат-карточка;
- текст/описание;
- связанные сущности: желание, челлендж, достижение;
- CTA: подписаться, спросить совет, скопировать желание, принять похожий челлендж, попроситься на обучение;
- реакции, комментарии, репост/сохранить.

### Composer

Режимы composer:

- `Post` - ручной пост;
- `Story` - короткий визуальный формат;
- `Progress` - системный автопост;
- `Wish` - пост о желании;
- `Lesson` - опыт/знание/инсайт.

Для `Progress`:

1. Пользователь нажимает "Сделать отчет".
2. Система показывает собранные за период данные.
3. Пользователь чекбоксами выбирает, что показать.
4. Пользователь выбирает шаблон: карточка, слайды, график, было/стало.
5. Пользователь добавляет свой текст/медиа.
6. Пользователь публикует или сохраняет черновик.

### Профиль автора

Профиль должен показывать:

- уровень;
- публичные системные бейджи;
- публичные желания;
- путь героя;
- лучшие посты;
- динамику за 30/365 дней;
- опыт/знания автора;
- кнопку подписки;
- кнопку спросить совет;
- кнопку попроситься на обучение/наставничество;
- кнопку вступить в команду или запросить переход, если правила команды разрешают.

### Публичный профиль пользователя

Публичный профиль - это страница пользователя, которую могут открывать другие пользователи из ленты, команды, рекомендаций, комментариев, Direct и списков контактов.

Всегда видимые поля:

- аватар;
- имя;
- уровень.

Эти поля нельзя скрыть, потому что они нужны для узнавания человека, доверия к системным фактам и базовой навигации по социальной части.

Остальные блоки профиля управляются владельцем:

- доходы;
- расходы;
- Core/Wallet-динамика;
- публичные желания;
- достижения;
- системные бейджи;
- командные показатели;
- лучшие посты;
- путь героя;
- статистика активности;
- опыт/знания автора.

Пользователь может вручную добавить:

- описание о себе;
- ссылки на внешние каналы;
- закрепленные фото;
- видео;
- посты личной ленты.

Личная лента профиля строится из `feed_posts` по `author_user_id`, как Instagram-профиль. Для MVP профильные фото и видео не требуют отдельной галереи: они публикуются как посты или медиа внутри постов через `feed_posts` + `feed_post_media`.

### Внешние соцсети и роль Open Abundance

Для MVP с лимитом Supabase/Vercel около 2GB Open Abundance не должен становиться хранилищем чужих фото и видео и не должен конкурировать с TikTok/Instagram/Telegram как еще одна развлекательная соцсеть.

Продуктовая роль:

- внешние соцсети - витрина, охват и публичная дистрибуция;
- Open Abundance - штаб пользователя: цели, желания, ресурсы, Core/Wallet, прогресс, команда, доказательства роста и следующие действия;
- внешний пост внутри Open Abundance получает смысл: к какой цели, дню, желанию, челленджу или результату он относится;
- пост из Open Abundance должен легко превращаться во внешний пост, чтобы пользователю не приходилось вручную пересобирать daily results в каждой соцсети.

MVP-принцип хранения:

- не загружать внешние фото/видео в Supabase Storage;
- хранить только URL, provider, normalized external id, безопасный caption/title, author handle, fetched_at/cache status и связь с `feed_posts`;
- thumbnail хранить только как внешний URL или вообще не хранить, если provider требует live embed;
- official embed грузить только по клику "Показать превью", чтобы не тащить тяжелые third-party scripts в каждую карточку feed;
- если embed недоступен, карточка остается полезной как ссылка + контекст роста в Open Abundance.

Inbound flow: внешний пост -> Open Abundance:

1. Пользователь нажимает "Добавить внешний пост" в feed/blog/profile или у конкретной цели/желания/challenge.
2. Вставляет ссылку на TikTok, Instagram, Telegram или другой поддержанный provider.
3. Сервер нормализует URL, определяет provider и external id.
4. Система создает `feed_posts.post_type = external_link` или связывает внешний источник с существующим постом.
5. Пользователь выбирает контекст: цель, желание, daily progress, challenge, achievement, команда или "просто в блог".
6. Карточка появляется в личном blog и, если `visibility = public`, в общей ленте.
7. В карточке всегда есть возвратные действия внутри Open Abundance: добавить вывод, связать с планом, создать задачу, отправить лидеру, добавить похожее желание, отметить как доказательство прогресса.

Outbound flow: Open Abundance -> внешние соцсети:

1. Система создает draft daily progress/achievement/level up/challenge post внутри Open Abundance.
2. Пользователь выбирает public blocks и видит preview приватности.
3. Система генерирует share package для внешних соцсетей:
   - короткий текст/caption;
   - публичную ссылку на пост/профиль Open Abundance;
   - stat card image позже, если появится генератор изображения;
   - UTM/source marker для возврата;
   - platform-specific text variants для Telegram, Instagram, TikTok.
4. В MVP кнопки экспорта работают через native share/copy:
   - "Скопировать текст";
   - "Скопировать ссылку";
   - "Поделиться";
   - "Открыть Telegram/TikTok/Instagram" без автоматической публикации.
5. После публикации вовне пользователь может вставить ссылку на внешний пост обратно в Open Abundance, и система прикрепит ее как external mirror к исходному OA-посту.
6. В посте Open Abundance показывается блок "Опубликовано вовне" со ссылками на внешние копии.

Retention-механики после перехода во внешнюю соцсеть:

- открывать внешний пост в новой вкладке/приложении, а в Open Abundance оставлять состояние "продолжить шаг";
- после outbound share показывать короткий чеклист: "вставить ссылку на опубликованный пост", "добавить вывод дня", "создать следующий шаг";
- every external link card должна иметь OA-first action, а не только кнопку ухода наружу;
- daily/weekly recap должен собирать не только посты, а прогресс: что пользователь сделал, чему научился, какие ресурсы выросли;
- внешние соцсети приводят внимание, но статус, уровень, Core, команда, желания и verified snapshots остаются в Open Abundance.

Provider policy для MVP:

- TikTok: поддержать link card и lazy official embed/oEmbed, не хранить видео;
- Telegram: поддержать public post widget по конкретной ссылке на пост, не пытаться импортировать весь канал;
- Instagram: в MVP считать link card основным режимом; live embed включать только после отдельной проверки Meta/oEmbed доступа и не делать критической зависимостью;
- unknown provider: показывать generic external link card без embed.

Reference points:

- TikTok Embed Videos: https://developers.tiktok.com/doc/embed-videos
- Telegram Post Widget: https://core.telegram.org/widgets/posts
- oEmbed spec: https://oembed.com/

### Приватность профиля

Уровни видимости для блоков профиля:

- `public` - видно всем пользователям;
- `followers` - видно подписчикам;
- `team` - видно лиду и прямой команде согласно командным правилам;
- `contacts` - видно пользователям из списка контактов;
- `private` - видно только владельцу.

Правила по умолчанию:

- аватар, имя и уровень всегда `public`;
- доходы, расходы, точные суммы Core/Wallet и финансовая динамика скрыты или требуют явного opt-in;
- публичные желания, достижения и бейджи можно показывать по умолчанию, но владелец может сузить видимость;
- системные факты не отдаются как сырые ledger-данные, а показываются только через публичный snapshot/summary;
- preview приватности должен показывать владельцу, что увидят все, подписчики, команда, контакты и сам владелец.

### Hero Path View

Отдельный экран:

- период: 7/30/90/365 дней;
- режим: слайд-шоу, графики, было/стало, таймлайн;
- карточки дней;
- ключевые события;
- публичные желания;
- доходы и расходы, если автор открыл;
- CTA: "Следить за путем", "Добавить похожее желание", "Принять челлендж".

## Автопостинг

### Период

В один автопост собирается статистика за 24 часа. Опубликовать можно после завершения периода в любой момент, история хранится в базе данных.

- отчет покрывает ровно один 24-часовой интервал;
- период считается по времени системы;
- публиковать можно только завершенный период, за который еще не было системного daily progress поста;
- нельзя сделать два системных daily progress поста за один и тот же период;
- пропущенные дни можно опубликовать позже как backfill.

### Источник данных

Система собирает:

- `level`;
- `core_balance`;
- `core_delta`;
- `wallet_income`;
- `task_income`;
- `total_income`;
- `expenses`;
- `tasks_completed`;
- `challenges_completed`;
- `time_in_app`;
- `active_days`;
- `streak`;
- `public_wishes`;
- `wish_progress`;
- `new_achievements`;
- `team_growth`;
- `team_bonus`;
- `manual_reflection`;
- `media_added_by_user`.

Не все данные обязаны быть в MVP. Важно сразу разделить:

- собранные системой факты;
- выбранные автором публичные факты;
- ручной текст/медиа автора.

Обязательные блоки daily progress автопоста:

- автор;
- ссылка на аккаунт/профиль автора;
- уникальный id/handle автора;
- уровень автора и визуальная отметка, если за день был level up;
- период отчета.
- общий доход в Core за завершенный день;
- сила личной команды: сумма уровней прямых участников, у которых автор является лидом.

Daily progress post должен строиться только по полностью завершенному системному дню. День считается завершенным, когда прошел daily job `run_daily_core_and_team_bonus`: начислены проценты от Core и рассчитаны командные бонусы. Для текущего MVP "общий доход в Core" считается как:

```text
total_core_growth = daily_core_accruals.core_amount + sum(team_core_growth_rewards.reward_amount where leader_user_id = author and bonus_date = accrual_date)
```

`daily_rate` и `reinvest_percent` не являются ростом за день, поэтому они не входят в публичный daily growth post. Доход от заданий/challenges и ручные пополнения Core должны войти в `total_core_growth` позже, когда для них появится отдельный daily ledger/audit source; сейчас эти источники нельзя надежно восстановить из существующих таблиц без риска двойного счета.

Опциональные блоки daily progress:

- точная сумма Core;
- прирост Core за период;
- время в системе;
- общий доход;
- доход от процентов Core;
- доход от команды;
- доход от продаж;
- доход от заданий;
- совокупные расходы;
- отдельные покупки;
- опубликованные достижения;
- новые публичные желания;
- исполненные публичные желания;
- выполненные задания;
- выполненные челленджи;
- пользовательский комментарий/рефлексия;
- прикрепленные изображения автора.

### Ежедневные автопубликации

Daily progress post остается базовым системным автопостом. После стабилизации daily growth нужно добавить отдельные daily draft sources, которые пользователь сможет включать или скрывать перед публикацией:

- новые публичные желания за завершенный день;
- исполненные публичные желания за завершенный день;
- расходы внутри системы за завершенный день.

Эти источники должны попадать в автопост только как агрегированные публичные snapshot-блоки. Сырые wish/expense записи не должны раскрываться в feed API без проверки visibility владельца и прав viewer. Для расходов по умолчанию нужен explicit opt-in, потому что это чувствительный финансовый блок.

Daily draft composer должен быть единым местом настройки видимости отдельных блоков перед публикацией: `public` блоки попадают и в общий feed, и в личный blog автора; `private` блоки остаются скрытыми для чужого viewer.

### Подтвержденность

Автопост получает системный бейдж, основанный на записи в централизованном реестре подтвержденных snapshot-данных.

```text
Verified by Abundance
```

Бейдж означает:

- факты из системных блоков взяты из базы;
- verified snapshot записан в реестр и не меняется после публикации;
- автор мог скрыть часть блоков;
- автор мог добавить ручной текст/медиа;
- ручной текст не является системно подтвержденным фактом.

### Шаблоны автопоста

MVP-шаблоны:

- `Daily Progress` - итоги 24 часов;
- `Wish Progress` - движение к желанию;
- `Challenge Done` - выполненный челлендж;
- `Level Up` - новый уровень;
- `Core Growth` - рост Core;
- `Month Recap` - 30 дней.

Будущие шаблоны:

- `Year Movie`;
- `Before / After`;
- `My Method`;
- `Lessons Learned`;
- `Team Growth`;
- `Mentor Case`.

## Рекомендации

### Цель рекомендаций

Рекомендации должны помогать пользователю:

- находить людей с похожими целями;
- видеть доказанные пути;
- копировать желания;
- перенимать опыт;
- находить наставников;
- находить челленджи и действия;
- возвращаться к собственному прогрессу.

### Сигналы

Сигналы для ранжирования:

- подписки;
- команда и лид;
- похожие желания;
- похожий уровень;
- близкий следующий уровень;
- активность автора;
- подтвержденные системные результаты;
- качество комментариев;
- сохранения;
- копирование желаний;
- принятие челленджей из поста;
- жалобы/скрытия;
- свежесть;
- разнообразие форматов.

### Разделы

- `For You` - персональная лента.
- `Following` - подписки.
- `Team` - лид, команда, обязательные посты лида.
- `Hero Paths` - длинные публичные пути.
- `Wishes Like Yours` - люди с похожими желаниями.
- `Level Near You` - люди рядом по уровню.
- `Mentors` - авторы, к которым можно попроситься на обучение.
- `Proof Posts` - системно подтвержденные автопосты.

### Анти-паттерны

Не делать:

- бесконечный кликбейт как главный мотив;
- приоритет только по времени просмотра;
- скрытые манипулятивные streak-потери;
- выдачу ручных заявлений за системно подтвержденные факты;
- принудительную публикацию приватных данных.

## Действия из поста

Каждый пост должен вести к действию:

- подписаться;
- сохранить;
- задать вопрос;
- написать в Direct;
- скопировать желание;
- добавить похожее желание;
- принять похожий челлендж;
- попроситься на обучение;
- попроситься в команду;
- открыть путь героя;
- посмотреть графики;
- поделиться наружу.

Особенно важное действие:

```text
Добавить себе такое желание
```

При нажатии:

1. Система открывает форму желания.
2. Предзаполняет название, категорию, примерную стоимость, визуальный референс.
3. Пользователь адаптирует желание под себя.
4. Система может предложить похожие челленджи и людей, которые уже идут по этому пути.

## Предлагаемая модель данных

```sql
create table public.feed_posts (
  id uuid primary key default gen_random_uuid(),
  author_user_id uuid not null references auth.users(id) on delete cascade,
  post_type text not null check (post_type in ('manual', 'auto_progress', 'wish', 'challenge', 'level_up', 'lesson', 'hero_recap', 'external_link')),
  visibility text not null default 'public' check (visibility in ('public', 'followers', 'team', 'contacts', 'private')),
  title text,
  body text,
  system_verified boolean not null default false,
  verified_snapshot_id uuid,
  linked_entity_type text,
  linked_entity_id uuid,
  media_layout text not null default 'none' check (media_layout in ('none', 'image', 'carousel', 'video', 'stat_card', 'mixed')),
  language_code text not null default 'ru',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);

create table public.feed_post_media (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references public.feed_posts(id) on delete cascade,
  media_type text not null check (media_type in ('image', 'video', 'stat_card')),
  storage_path text,
  external_url text,
  alt_text text,
  sort_order integer not null default 0,
  created_at timestamptz not null default now()
);

create table public.feed_post_external_links (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references public.feed_posts(id) on delete cascade,
  provider text not null check (provider in ('tiktok', 'instagram', 'telegram', 'youtube', 'x', 'website', 'unknown')),
  external_url text not null,
  external_post_id text,
  author_handle text,
  title text,
  caption text,
  thumbnail_url text,
  embed_status text not null default 'link_only' check (embed_status in ('link_only', 'available', 'blocked', 'failed')),
  relation text not null default 'source' check (relation in ('source', 'mirror')),
  fetched_at timestamptz,
  created_at timestamptz not null default now(),
  unique (post_id, provider, external_url)
);

create table public.user_profile_links (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  link_type text not null,
  label text,
  url text not null,
  visibility text not null default 'public' check (visibility in ('public', 'followers', 'team', 'contacts', 'private')),
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.user_profile_visibility_settings (
  user_id uuid primary key references auth.users(id) on delete cascade,
  settings jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.progress_snapshots (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  period_type text not null check (period_type in ('daily', 'weekly', 'monthly', 'yearly')),
  system_period_key text not null,
  period_start timestamptz not null,
  period_end timestamptz not null,
  stats jsonb not null,
  stats_hash text,
  created_at timestamptz not null default now(),
  unique (user_id, period_type, system_period_key)
);

create table public.feed_post_stat_blocks (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references public.feed_posts(id) on delete cascade,
  snapshot_id uuid not null references public.progress_snapshots(id) on delete restrict,
  block_key text not null check (block_key in ('level', 'total_core_growth', 'team_strength', 'core_growth', 'wallet_income', 'daily_rate', 'reinvest')),
  label text not null,
  value jsonb not null default '{}'::jsonb,
  visibility text not null default 'private' check (visibility in ('public', 'followers', 'team', 'contacts', 'private')),
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (post_id, block_key)
);

create table public.feed_reactions (
  post_id uuid not null references public.feed_posts(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  reaction_type text not null default 'like',
  created_at timestamptz not null default now(),
  primary key (post_id, user_id, reaction_type)
);

create table public.feed_comments (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references public.feed_posts(id) on delete cascade,
  author_user_id uuid not null references auth.users(id) on delete cascade,
  body text not null,
  created_at timestamptz not null default now(),
  deleted_at timestamptz
);

create table public.feed_saves (
  post_id uuid not null references public.feed_posts(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (post_id, user_id)
);

create table public.feed_views (
  post_id uuid not null references public.feed_posts(id) on delete cascade,
  viewer_user_id uuid references auth.users(id) on delete cascade,
  viewed_at timestamptz not null default now(),
  view_source text,
  primary key (post_id, viewer_user_id)
);
```

Для MVP `stats jsonb` в `progress_snapshots` быстрее и гибче, чем отдельные колонки на каждый показатель. Позже самые важные показатели можно вынести в typed columns/materialized views для рекомендаций.

`stats_hash` нужен как основа будущего централизованного реестра: verified-пост ссылается на неизменяемый snapshot, а hash позволяет проверить, что подтвержденные данные не были переписаны.

## Канонические решения по user content — 2026-08-02

Первый user-content slice развивает уже существующий feed, а не создаёт вторую социальную подсистему.

Хранение:

- собственные MVP-файлы загружаются в существующий private Supabase Storage bucket `feed-media`; в БД хранятся только path, metadata, ownership, visibility и processing status;
- доступ выдаётся через server-side visibility check и short-lived signed URL; public row сам по себе не раскрывает private/team media;
- изображения сжимаются и получают размеры/thumbnail; видео сначала ограничено короткими файлами или link-only без сложного streaming/transcoding;
- Supabase Storage — MVP-адаптер, а не вечный vendor lock-in. При достижении лимита, проблемах доступности или стоимости media переносится за `media.open-abundance.com` в S3-compatible storage/CDN без изменения post contract;
- внешние TikTok/Instagram/Telegram/YouTube файлы не копируются: хранится URL + metadata + relation `source|mirror`, embed загружается только после действия пользователя.

Порядок социальных действий:

1. ручной текст + first-party image/short video;
2. одна реакция `like` с unique user/post;
3. плоские комментарии с soft-delete и author controls; replies и отдельный abuse/report UX появляются только после отдельного решения;
4. repost как новый пост-ссылка на canonical original с optional commentary, без копирования media;
5. Daily Progress и verified result используют те же cards/visibility rules;
6. saves, несколько эмоций, глубокие ветки и full follows graph — после данных MVP.

Repost всегда повторно проверяет доступ к original. Private/team/followers content нельзя раскрыть через repost, notification, counter или external share.

Внешнее распространение: сначала share package (`caption + public OA URL + selected stat blocks`), ручная публикация пользователем и сохранение mirror URL. Official posting APIs добавляются только при доказанном спросе и наличии moderation/permission contract. KPI — onboarding, first result, D1 и activated referrals, а не clicks/shares сами по себе.

Для закрытой когорты в этом MVP не вводятся автоматическая модерация, премодерация, moderation queue или отдельный report/mute/block UX. Если появится очевидный проблемный материал или внешний сигнал, основатель/оператор разбирает конкретный пост вручную и при необходимости архивирует или удаляет его. Публичный traffic gate и отдельные abuse-инструменты остаются будущим решением.

### Decision-complete MVP plan — 2026-08-02

Цель среза: превратить подтверждённый результат или личный прогресс пользователя в безопасный first-party post, который можно обсудить, переиспользовать ссылкой и вручную вынести наружу.

Граница реализации:

- ручной текстовый пост с одним first-party media-файлом: изображение или короткое видео;
- одна реакция `like`, плоские комментарии и canonical repost;
- Daily Progress и verified result используют тот же post/card contract, но не получают новые финансовые поля;
- outbound share package создаётся вручную: caption, публичная OA-ссылка и выбранные публичные stat blocks;
- external mirror сохраняется после ручной публикации пользователем; автоматический cross-posting не делается;
- full follows graph, replies, saves, несколько реакций, автоматическая модерация, сложный video pipeline и внешние posting APIs не входят.

Media/storage contract:

- использовать private Supabase Storage bucket `feed-media`; в БД хранить только storage path, MIME/type, size, dimensions/duration, ownership, visibility и processing status;
- выдавать media только после server-side visibility check через short-lived signed URL;
- разрешить один файл на пост: JPEG/PNG/WebP до 8 MB или MP4 до 30 секунд и 25 MB; без server-side transcoding, streaming pipeline и обязательного thumbnail worker;
- принимать только валидированные MIME/type и размер, отклонять остальные файлы; удалить загруженный объект при отмене или soft-delete поста;
- сохранить текущий post contract так, чтобы позднее заменить Storage adapter на S3-compatible storage/CDN без изменения feed API.

Visibility and privacy:

- в composer текущего среза доступны `public` и `private`; `followers`, `team` и `contacts` не открываются до готовности соответствующих relationship guards;
- опубликованный `public` post виден в `People → Feed`, личный `private` post — только автору;
- draft/deleted/private/team/followers content не раскрывается через repost, share package, external mirror, counters или notifications;
- canonical repost повторно проверяет доступ к original на сервере и хранит только ссылку на original post с optional commentary; media не копируется.

Idempotency and actions:

- `like` имеет unique key `(user_id, post_id)`; повторный `like` безопасен, снятие реакции выполняется отдельным delete;
- comment сохраняется с автором, post id, body, created/updated timestamps и soft-delete; повтор запроса с тем же client idempotency key не создаёт дубль;
- canonical repost имеет unique key `(user_id, original_post_id)`; повторный repost возвращает уже существующий canonical post;
- author controls ограничены редактированием/soft-delete собственных постов и комментариев; чужой контент не редактируется пользователем.

Acceptance and manual scenario:

1. Автор создаёт draft с текстом и одним изображением или коротким видео.
2. Публикует его как `public` или `private` и видит корректную карточку в blog/feed согласно visibility.
3. Другой авторизованный пользователь ставит один `like` и оставляет плоский комментарий; повтор запроса не создаёт дубль.
4. Автор или доступный viewer создаёт canonical repost; original остаётся единственным media source.
5. Автор собирает share package, вручную публикует его во внешнем канале и сохраняет external mirror URL.
6. Повторное открытие feed/detail не раскрывает private/draft media и не создаёт дубликатов.

Технический выход среза: local migration/API/UI contract review, typecheck, lint и production build выполнены; remote migration, bounded HTTP smoke и один ручной User QA-сценарий остаются отдельными шагами без утверждения production.

### Implemented — 2026-08-02

- migration `20260802120000_user_content_growth_loop.sql` применена к linked Supabase и сверена в remote history; она добавляет `repost_of_post_id`, idempotent likes/comments, RLS и video MIME/size contract;
- добавлены first-party manual post API, private `feed-media` upload/delete API с signed URL, server-side MIME/size/duration checks и очисткой storage при soft-delete;
- добавлены idempotent like/comment/repost API, canonical source loading в Feed API и ручное сохранение `relation = 'mirror'` для external share;
- Blog → Drafts получил manual composer для текста, public/private visibility, одного image/video media-файла и publish; detail получил like, flat comments, canonical repost, share package и manual mirror URL;
- private/draft posts не попадают в public feed и не принимаются interaction/mirror endpoints; автоматическая модерация, premoderation и moderation queue не добавлялись, проблемный материал остаётся ручным операционным исключением;
- `pnpm exec tsc --noEmit`, `pnpm lint` и эскалированный `pnpm build` пройдены; REST read-only check новой таблицы вернул HTTP 200; in-app browser в текущей сессии недоступен, ручной User QA остаётся впереди.

## MVP

### Current Status — 2026-07-15

`Verified Reality Feed` был активным шагом после ручного подтверждения Home/Today, Core reward и MVP receipt и 2026-08-02 подтверждён пользователем. Для первого slice выбран только server-backed `Challenge Done`: карточка строится из факта завершения challenge и его verification metadata, без reward amount, ledger или финансовых обещаний.

- 2026-07-15: первый content slice перенесен из локального массива в Supabase: migration `20260715120000_reality_feed_demo_posts.sql` применена и создает 23 идемпотентных `feed_posts.post_type = reality_demo`, 46 RU/EN переводов от первого лица в `feed_post_translations` и 23 внешних изображения в общей `feed_post_media`. `SocialApp` показывает их как обычные посты общей ленты с бейджем `Демо-история`; это не testimonials и не verified system results.
- `People → Feed` остается вторичной социальной вкладкой; стартовый маршрут приложения — `Goals → Notes` для offline-first работы.
- Verified system facts, `Демо` истории и ручные пользовательские посты должны иметь разные типы/бейджи и не смешиваться в один недоказуемый narrative.
- Текущий `feed_posts`/stat-block фундамент можно переиспользовать, но публичный snapshot challenge completion должен иметь отдельный server-backed источник и idempotent source key.
- CTA из verified `Challenge Done` должен вести к challenge/Today; reward history, ledger proof, recommendations и полный social graph остаются следующими этапами.

### Implemented — 2026-08-01

- migration `20260724220000_challenge_completion_snapshots.sql` применена к linked Supabase; уникальный snapshot связывает user/challenge completion с одним feed post.
- Feed API возвращает `system_verified` и только связанный snapshot для уже разрешённого feed/blog post; verified detail показывает challenge title, verification type, completion date и CTA в Challenges.
- Detail маркирует verified карточки отдельно от `Демо-история` и `История Abundance`; плитки-обложки не содержат плашек и не перекрывают контент. `/api/social/verified-challenges` ограничен текущим пользователем, поэтому чужие draft snapshots не раскрываются.
- Личные `Черновики событий` явно показывают verified badge, completion metadata и подсказку о публикации в `People → Feed`, чтобы пользователь не путал системный результат с обычным daily draft.
- Пустая общая лента теперь объясняет следующий шаг и ведёт CTA в challenge; пустые фильтры блога/отзывов сохраняют нейтральное состояние.
- Completion receipt теперь ведёт напрямую в собственный `Blog → Drafts`, а `SocialApp` загружает system drafts на этом маршруте и автоматически открывает вкладку drafts.
- После успешной публикации verified draft `SocialApp` переключает пользователя обратно на `People → Feed`, чтобы подтверждённый результат был виден сразу.
- Безопасная MVP-модель остаётся draft-first: completion создаёт системный draft, пользователь публикует его через личные черновики событий. Reward amount, ledger и финансовая история не добавлялись.

### Confirmed — 2026-08-02

Пользователь подтвердил draft-first сценарий: Core challenge → Открыть черновик → Blog → Drafts → опубликовать → People → Feed → обновить и проверить отсутствие дубля. Verified, demo, system и другие бейджи остаются только внутри раскрытой detail-карточки; на обложках они не показываются.

### Narrative Direction — 2026-07-15

Для demo-историй принят более личный общий нарратив: герой сначала находится в тяжелой точке — нелюбимая работа, выгорание, тревога за семью, ощущение тупика или давно отложенная мечта. Затем он случайно или через знакомого узнает об Abundance: его приглашают, подсказывают или он сам натыкается на проект. Важно, что герой не верит в обещания и не меняет жизнь за один день — сначала пробует из любопытства, делает маленький шаг и наблюдает за собой.

Дальше Abundance появляется в рассказе через опыт героя: он формулирует желание, возвращается к нему в Goals/Notes, выполняет небольшие действия в Today и постепенно замечает, что у него стало больше ясности, опоры и вариантов. Через время возникает личное осознание: «я действительно могу менять свою жизнь». Финал — не рекламное обещание, а субъективное ощущение героя: стало проще принимать решения, выбирать ритм, развивать свое дело, быть рядом с близкими и возвращаться к давним желаниям.

Обязательные правила подачи:

- рассказ от первого лица, с конкретными эмоциями и сомнениями героя;
- Abundance — точка входа и среда для последовательных действий, а не магическая причина успеха;
- сначала любопытство и маленькая проба, затем постепенный накопительный эффект;
- не обещать гарантированный доход, постоянный рост, легкий уход с работы или одинаковый результат для каждого;
- не превращать fictional demo story в отзыв реального пользователя: бейдж `Демо-история` и системная маркировка сохраняются;
- финал может быть теплым и очень хорошим, но герой не обязан выглядеть безупречно счастливым: важнее ощущение свободы, ясности и реального выбора.

### System Story Direction — 2026-07-19

Для Reality Feed подготовлена отдельная серия `system_story` от системного аккаунта `Abundance System`. Это не рассказы пользователей и не verified facts, а последовательное объяснение того, почему высокая производительность не гарантирует доступ к благам, как автоматизация и концентрация власти меняют старую модель распределения и какую альтернативу предлагает Abundance.

- Реализованная серия содержит 12 глав; черновое продолжение добавляет главу 13 о выходе за рамки спора «коммунизм или капитализм» и практической post-scarcity модели Abundance.
- Каждая глава начинается с узнаваемой сегодняшней боли или тревоги, читается примерно за полминуты и сопровождается отдельным фотобрифом для вертикального изображения 4:5. Визуал должен передавать одну реальную эмоцию или контраст, а не показывать абстрактный «успешный успех».
- Истории должны разделять наблюдение, интерпретацию и проектное решение. Тезисы об экономике, «искусственном дефиците», финансовых потоках и росте производительности требуют отдельного source pack и не должны подаваться как установленные факты без источников.
- В ленте системный пост получает отдельный тип/бейдж и ведет в профиль `Abundance System`; в профиле главы идут в фиксированном порядке, как одна серия.
- Системный аккаунт объясняет позицию проекта, но не является непогрешимым авторитетом: для алгоритмов и smart contracts нужны прозрачные правила, право оспаривания, человеческий контроль и возможность выхода.
- 2026-07-19: migration `20260719123000_reality_feed_updated_demo_and_system_stories.sql` применена к Supabase: добавлены системный аккаунт, 12 ordered `system_story`, 24 RU/EN перевода, 12 Unsplash-изображений и metadata серии. `SocialApp` показывает системный аватар, отдельный бейдж и фото 4:5; отдельный профиль системного аккаунта и возврат в ленту пока не реализованы.
- 2026-07-24: после успешного теста первой главы все 35 изображений Reality Feed (`23 reality_demo + 12 system_story`) переведены на разные проверенные `i.pinimg.com` URL миграцией `20260724181000_pinterest_reality_feed_media.sql`; исходные Unsplash URL и source metadata сохранены для будущего переноса или отката.

Подробный draft: `docs/REALITY_FEED_SYSTEM_STORIES_PLAN.md`.

### Отложенная media-инфраструктура

Pinterest hotlink решает текущую проблему доступности, но остается временным внешним источником без контролируемого SLA и гарантии сохранности URL. Целевая архитектура для растущего редакционного и пользовательского медиа:

```text
Open Abundance → media.open-abundance.com → CDN → S3-compatible Object Storage
```

Что потребуется от владельца проекта:

1. Выбрать провайдера, доступного целевой аудитории в России: например Timeweb Cloud S3, Yandex Object Storage или Selectel S3.
2. Создать публичный bucket для редакционных изображений; пользовательские материалы в будущем хранить отдельно с собственными правилами доступа.
3. При необходимости создать поддомен `media.open-abundance.com` и направить его на CDN/storage endpoint.
4. Добавить секреты только в локальное окружение и настройки deployment, не коммитить их:

```text
MEDIA_S3_ENDPOINT=
MEDIA_S3_REGION=
MEDIA_S3_BUCKET=
MEDIA_S3_ACCESS_KEY_ID=
MEDIA_S3_SECRET_ACCESS_KEY=
MEDIA_PUBLIC_BASE_URL=
```

5. Подтвердить допустимый бюджет, лимит хранения и исходящего трафика.
6. После настройки проверить production через российского провайдера.

После этого Codex может реализовать upload pipeline, WebP/AVIF и responsive variants, стабильные content-addressed keys, cache headers, перенос существующих медиа, обновление URL миграцией, сохранение attribution и резервный сценарий смены провайдера.

Рабочая формула поста: «мне было плохо и я не видел выхода → случайно узнал об Abundance → попробовал без больших ожиданий → сделал несколько маленьких шагов → заметил первые изменения в себе и быту → понял, что могу менять направление → сейчас живу проще и ближе к своей мечте».

Первые пять переписанных постов приняты по общей дуге. Следующие пять (`small-town-remote-career`, `designer-second-career`, `teacher-independent-practice`, `maker-to-small-brand`, `local-service-online`) подготовлены в более разговорной редакции: с разным способом знакомства с Abundance, короткими бытовыми фразами и меньшим количеством повторяющихся конструкций «я сделал / я понял». В десять постов добавлены разные мягкие CTA от лица героя. 2026-07-19 эти десять RU-текстов и их EN-локализации применены к существующим Supabase rows по стабильным `source_key`; изображения сохранены.

### MVP-1: Basic Feed

- ручной текстовый пост;
- автопост `Level Up`;
- автопост `Challenge Done`;
- список постов;
- реакции;
- комментарии;
- видимость `public/private`;
- системный бейдж verified для автопостов.

### MVP-2: Daily Progress Post

- daily snapshot;
- выбор видимых блоков;
- единый шаблон карточки;
- визуально интересная stat card, не просто таблица цифр;
- добавление ручного текста;
- прикрепленные изображения автора;
- один daily progress пост на период;
- история daily progress постов в профиле.

### MVP-3: Wishes And Hero Path

- пост желания;
- кнопка "Добавить себе такое желание";
- 30-дневное слайд-шоу;
- график Core/дохода;
- вкладка Hero Path в профиле.

### MVP-4: Recommendations

- `Following`;
- `Team`;
- `For You` на простом скоринге;
- рекомендации похожих желаний;
- подбор авторов рядом по уровню;
- сохранения и скрытия как сигналы качества.

## Принятые решения

### Daily Progress

1. Период автопоста.
   Решение: один daily progress автопост покрывает ровно 24 часа по времени системы.

2. Публикация.
   Решение: публиковать можно после завершения периода в любой момент. История периодов и snapshot-данных хранится в базе.

3. Дубли.
   Решение: нельзя сделать два системных daily progress поста за один и тот же период.

4. Backfill.
   Решение: пропущенные дни можно опубликовать позже, если snapshot за период сохранен.

5. Обязательные данные.
   Решение: в daily progress всегда есть автор, ссылка на аккаунт/уникальный id, уровень автора и период отчета.

6. Опциональные данные.
   Решение: все остальные показатели автор может убрать из автопоста.

### Публичность Показателей

1. Уровень.
   Решение: уровень показывается всегда.

2. Core.
   Решение: точную сумму Core и прирост Core автор может включить или выключить в настройках автопостинга.

3. Расходы.
   Решение: для MVP автор может включить общую сумму расходов за период в настройках автопостинга.

4. Покупки.
   Решение: позже можно показывать список покупок за период: картинка товара, сумма, ссылка на товар. Категории можно включать/выключать в настройках, отдельные позиции можно выбирать вручную перед публикацией.

### Форматы

1. Видео.
   Решение: в MVP не делаем полноценный видеохостинг. Сначала нужен единый автопост-формат со статистикой как слайд/stat card, плюс прикрепленные картинки и текст автора.

2. Stories.
   Решение: пока не фиксируем исчезающие stories. Системные данные о прогрессе сохраняются в базе в любом случае.

3. Визуальность автопоста.
   Решение: даже MVP-автопост должен быть визуально интересным, а не сухой таблицей.

### Социальные Действия

1. Комментарии.
   Решение: по умолчанию комментировать могут все, автор может ограничить.

2. Счетчики.
   Решение: нужно спланировать по ресурсам просмотры, реакции, комментарии и подписку на автора.

3. Модерация.
   Решение: премодерации публичных автопостов в MVP нет.

### Verified Registry

1. Подтверждение.
   Решение: verified-статус лучше делать не просто бейджем, а ссылкой на централизованный реестр/snapshot, который нельзя незаметно изменить.

2. Бейдж.
   Решение: если пост содержит stat blocks, бейдж/ссылка на verified snapshot не скрывается.

## Варианты Первого Экрана Social

### Вариант A: `For You`

Плюсы:

- сразу дает ощущение живой соцсети;
- быстрее показывает чужие пути и желания;
- лучше для вдохновения и удержания.

Минусы:

- сложнее сделать качественно без хороших рекомендаций;
- новый пользователь может уйти в просмотр вместо действия;
- нужен контроль качества контента.

### Вариант B: Профиль / Мой Путь

Плюсы:

- фокусирует пользователя на собственном прогрессе;
- проще для MVP;
- естественно ведет к daily progress посту.

Минусы:

- слабее ощущение сообщества;
- меньше поводов подписываться и взаимодействовать.

### Вариант C: `Team`

Плюсы:

- подчеркивает связь с лидом и командой;
- хорошо ложится на обязательную подписку на лида;
- меньше шума, больше релевантности.

Минусы:

- у новых пользователей команда может быть пустой или слабой;
- хуже показывает широту возможностей платформы.

### Вариант D: Гибрид

Первый экран состоит из:

- верхняя карточка "Мой путь сегодня";
- 1-2 поста лида/команды;
- 3-5 рекомендованных verified-постов;
- быстрый composer daily progress.

Рекомендуемое направление для MVP: гибрид, потому что он не превращает Social в пассивную ленту и одновременно показывает других людей.

## Предложения и улучшения

### UX

- Добавить компактный режим карточки daily progress: автор, уровень, период и 1-3 выбранных показателя.
- Добавить expanded view: все открытые автором показатели, графики и связанные посты.
- Добавить tooltip "Почему verified?", который объясняет, какие блоки подтверждены системой.
- Добавить preview приватности перед публикацией: что увидят все, подписчики, команда и сам автор.
- Для расходов и покупок использовать отдельные toggles, потому что это чувствительные данные.
- Добавить быстрые шаблоны текста: "что получилось", "что было сложно", "что попробую завтра".

### Данные

- В `progress_snapshots.stats` хранить raw values, display labels и visibility defaults.
- Для доходов хранить breakdown: `core_interest`, `team_bonus`, `tasks`, `sales`, `other`.
- Для расходов хранить минимум два уровня: `expenses_total` и `purchases[]`, где отдельные покупки публикуются только opt-in.
- Сохранять `system_period_key`, например `YYYY-MM-DD` в системной timezone, чтобы проще запрещать дубли.
- Для verified-постов хранить snapshot immutable: после публикации исходные цифры поста не меняются, даже если текущий баланс уже вырос.
- Для внешних соцсетей хранить lightweight metadata в `feed_post_external_links`, а не копировать медиа в Supabase Storage.
- Для outbound-публикаций хранить внешние ссылки как `relation = 'mirror'`, чтобы исходный Open Abundance пост оставался каноническим.
- Для inbound-постов хранить внешнюю ссылку как `relation = 'source'`, а контекст роста задавать через `linked_entity_type`/`linked_entity_id` или отдельные связки позже.
- Embed metadata считать cacheable и необязательной: если provider недоступен, ссылка и OA-контекст должны продолжать работать.

### Рекомендации

- Добавить boost для постов, после которых читатели сделали полезное действие: скопировали желание, приняли челлендж, задали вопрос, подписались на путь.
- Понижать посты, которые собирают просмотры, но не приводят к действиям роста.
- Разделить рекомендации на "вдохновиться" и "сделать так же": первые могут быть эмоциональными, вторые должны иметь понятные действия.
- Для новых пользователей показывать больше Hero Paths с понятным стартом, а не только высокоуровневых авторов.

### Hero Path

- Автоматически собирать "серии": несколько daily progress постов подряд.
- Показывать gaps в пути честно: пропущенные дни, паузы, возвращения.
- Добавить режим "мой следующий похожий шаг" под чужим Hero Path.
- Добавить подбор похожих желаний из Hero Path автора.

## Пошаговое внедрение

1. Зафиксировать типы постов и видимость.
2. Создать таблицы `feed_posts`, `feed_post_media`, `progress_snapshots`, reactions/comments/saves.
3. Сделать ручной composer.
4. Сделать автопосты для `Level Up` и `Challenge Done`.
5. Сделать daily progress snapshot.
6. Сделать UI выбора stat blocks.
7. Сделать verified stat card.
8. Сделать публичный профиль с обязательными полями: аватар, имя, уровень.
9. Добавить настройки видимости блоков профиля.
10. Добавить ссылки профиля и личное описание.
11. Сделать профиль с постами, медиа и публичными желаниями.
12. Добавить "Добавить себе такое желание".
13. Добавить Hero Path 30 дней.
14. Добавить простые рекомендации.
15. В будущем отдельно решить abuse/complaints UX; это не часть текущего Content Loop.

### Пошаговое внедрение внешних соцсетей

1. Добавить `external_link` как тип поста и `feed_post_external_links` как lightweight metadata слой без загрузки внешнего media в Storage.
2. Сделать inbound composer "Добавить внешний пост": paste URL -> normalize provider/id -> создать карточку в личном blog.
3. Поддержать provider detection для TikTok, Telegram, Instagram и generic URL.
4. Для MVP показывать link card по умолчанию: provider, author/title/caption если доступны, кнопки "Открыть", "Показать превью", "Связать с ростом".
5. Добавить lazy embed: TikTok и Telegram грузить только после клика; Instagram оставить link card до отдельной проверки Meta/oEmbed доступа.
6. Добавить выбор контекста роста для inbound-карточки: цель, желание, daily progress, challenge, achievement, команда или "просто в блог".
7. Добавить OA-first actions на external card: создать задачу, добавить вывод, отправить лидеру, добавить похожее желание, отметить evidence.
8. Для outbound из daily progress сделать share package: caption, публичная ссылка OA, selected stat blocks, source marker.
9. Добавить действия "Скопировать текст", "Скопировать ссылку", "Поделиться", "Открыть внешнюю соцсеть" без автоматической публикации в MVP.
10. После outbound share показывать follow-up: "вставить ссылку на опубликованный внешний пост", чтобы сохранить mirror в Open Abundance.
11. Хранить внешние копии OA-поста как `feed_post_external_links.relation = 'mirror'`.
12. В detail OA-поста показывать блок "Опубликовано вовне" со ссылками на mirrors.
13. Позже добавить stat card image/export, если понадобится визуальный asset для Instagram/TikTok, но хранить его как generated artifact с TTL или пересборкой, а не как обязательный вечный media-файл.
14. Позже рассмотреть официальные posting APIs только там, где это оправдано: Telegram Bot/Share, TikTok Content Posting API, Meta publishing через отдельный review.

## Проверки

- Публичный профиль всегда показывает аватар, имя и уровень.
- Скрытые доходы, расходы, желания и достижения не попадают в чужой профиль/API.
- Личная лента профиля показывает только посты, доступные текущему viewer.
- Видимость `contacts` работает отдельно от `followers` и `team`.
- Профильные фото и видео отображаются через `feed_posts` + `feed_post_media`, без отдельной MVP-галереи.
- Внешний TikTok/Telegram/Instagram URL создает lightweight post/link card без загрузки внешнего media в Supabase Storage.
- Lazy embed не грузит third-party scripts до действия пользователя "Показать превью".
- Если external embed недоступен, карточка остается доступной как ссылка и сохраняет связь с целью/желанием/прогрессом.
- Daily progress post можно подготовить для внешней публикации через copy/share package без ручной пересборки текста.
- После публикации вовне пользователь может прикрепить внешний URL как mirror к исходному Open Abundance посту.
- Общая лента не показывает private/draft external links другим пользователям.

## Current Status

Implemented 2026-06-05:

- добавлены `bio`, `user_profile_links`, `user_profile_visibility_settings` и видимость `public/followers/team/contacts/private`;
- добавлены API для собственного профиля и просмотра публичного профиля другого пользователя;
- в Social UI добавлено редактирование описания, одной внешней ссылки и видимости блоков;
- публичный профиль фильтрует `bio` и ссылки по отношению viewer к владельцу профиля.
- добавлены `progress_snapshots`, `feed_posts`, `feed_post_stat_blocks` для daily Core progress posts;
- добавлены API `GET /api/social/feed`, `POST /api/social/feed/daily-progress/draft`, `PATCH /api/social/feed/posts/[postId]`;
- в Social UI добавлены вкладки `feed` и `blog`: daily draft composer, публикация public-поста, общий feed, личный blog и modal detail поста;
- public feed показывает только `published + public + deleted_at is null`, а личный blog владельца показывает его drafts/published/archived.

Implemented 2026-06-07:

- добавлен `feed_posts.post_type = external_link` для lightweight external social posts;
- добавлена таблица `feed_post_external_links` с provider, external URL/id, optional metadata, embed status и relation `source|mirror`;
- для `feed_post_external_links` добавлены индексы, grants, RLS policies и updated_at trigger;
- внешние соцсети на уровне схемы поддерживаются без загрузки внешних фото/видео в Supabase Storage.
- daily draft title/body обновлен с системного `Daily Core progress for YYYY-MM-DD` на `My Growth: DD Month`;
- daily growth stat blocks обновлены: `level`, `total_core_growth`, `team_strength`; `daily_rate` и `reinvest` больше не создаются для новых/пересинхронизированных daily drafts;
- `total_core_growth` сейчас включает daily Core reinvest amount и командный бонус автора за этот день; challenge/task rewards и ручные пополнения Core остаются pending до отдельного ledger source;
- stat blocks для daily growth создаются публичными по умолчанию, поэтому public feed показывает полный growth post, а private-блоки по-прежнему не раскрываются чужому viewer.
- видимость отдельных daily post блоков настраивается в daily draft composer перед публикацией; это единая точка выбора, какие snapshot-блоки попадут в общий feed и публичный blog view.
- добавлен inbound composer/API для внешней ссылки: paste URL -> normalize provider/id/handle -> создать `feed_posts.post_type = external_link` и строку `feed_post_external_links.relation = 'source'`;
- public feed/blog возвращают `externalLinks` вместе с постом и показывают link-only preview без iframe и без загрузки внешнего media в Supabase Storage.
- опубликованный пост имеет одинаковый публичный вид в feed, blog и detail: после `status = published` UI/API показывают только публичные блоки, даже если viewer является автором;
- автор может удалить свой пост через soft-delete `feed_posts.deleted_at`; пост исчезает из общего feed, blog и detail, а связанные snapshot/link rows остаются для истории и отладки.

Implemented 2026-07-24 — public project reviews:

- добавлен `feed_posts.post_type = project_review` и отдельная публичная таблица `feed_project_review_metadata`;
- текст публичного отзыва отделён от приватной beta-анкеты `challenge_feedback_submissions`;
- Feed получил серверный фильтр `postType=project_review`, курсорную пагинацию, среднюю оценку, количество и распределение 5–1 звезда;
- карточка и detail показывают общую оценку, оценку миссии, отношение к проекту, полезную область и обязательную отметку о награде `Core +3$`;
- автор может редактировать или soft-delete публичный отзыв; приватная анкета и уже начисленная награда при этом не меняются;
- реакции, комментарии, ответы разработчиков и произвольные теги остаются вне первой версии.

Pending:

- lazy embeds для внешних ссылок после стабилизации link-only preview;
- outbound share package для daily progress/achievement posts и сохранение external mirrors;
- daily ledger/audit source для challenge/task rewards и ручных пополнений Core, чтобы включать их в `total_core_growth` без риска двойного счета;
- daily draft sources для новых публичных желаний, исполненных публичных желаний и расходов внутри системы;
- generalized multi-media upload поверх существующего `feed-media`/cover foundation, ручные текстовые посты, like, плоские комментарии, canonical repost, сохранения и grid/list режим blog;
- visibility-фильтрация реальных желаний, достижений, доходов, расходов и постов после появления этих социальных сущностей;
- отдельные публичные profile URLs вне текущего Social modal.

Planned 2026-06-07:

- для MVP внешние TikTok/Instagram/Telegram материалы не копируются в Supabase Storage;
- Open Abundance хранит lightweight ссылку, metadata, relation `source|mirror` и связь с ростом пользователя;
- inbound external posts нужны как evidence/контекст роста внутри blog/feed;
- outbound из Open Abundance должен быть удобным: copy/share package, публичная ссылка OA, затем сохранение внешнего mirror URL обратно в исходный пост;
- Open Abundance остается канонической базой плана, ресурсов и verified progress, а внешние соцсети используются как витрина и канал охвата.

## Открытые вопросы

Решено для первого slice: Supabase `feed-media` как MVP storage adapter, один media-файл на пост, лимиты 8 MB для image и 30 секунд/25 MB для MP4, public/private visibility, одна реакция `like`, плоские комментарии, canonical repost, ручной outbound share и запрет копирования external media. Проактивная модерация и moderation queue не входят; проблемные материалы обрабатываются вручную по необходимости.

Остаётся определить:

1. retention originals и момент миграции в S3-compatible storage;
2. устройство centralized verified registry: immutable snapshot/hash или отдельный append-only ledger;
3. первый stat-card/export формат после text/link share;
4. правила видимости счетчиков и безопасных финансовых блоков;
5. какой Social home проверять после Basic Feed: профиль/мой путь, `For You`, `Team` или hybrid;
6. может ли автор скрыть verified post из public feed, сохранив immutable private history;
7. нужен ли отдельный abuse/report UX после появления публичного трафика.

## Current UI Status (2026-07-25)

Лента, личные и публичные блоги используют общий gallery-компонент с трёхколоночными плитками `4:5`. Плитка выбирает обложку из медиа, желания или внешней ссылки; по нажатию открывается существующая detail-карточка без изменения API, приватности или действий публикации.

## Свайпы в карточке поста (2026-10-13)

Открытая из ленты карточка поста стала конечной серией: свайп вправо — «интересно», влево — «не моё», оба ведут к следующей истории; стрелки и клавиши дублируют жесты; после последней истории серия заканчивается без автоподгрузки. Подробности — [PRODUCT_VISION_LOW_LOAD_PLAN.md §10](PRODUCT_VISION_LOW_LOAD_PLAN.md#10-статус-реализации).
