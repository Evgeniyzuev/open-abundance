# Автопостинг сезона наставников

Решение Евгения от 2026-12-02: посты реалити Алины и Марка должны выходить каждый день, даже если никто не заходит в проект.

[Агент Марка](MARK_AGENT.md) готовит отдельный редакторский отчёт до автопостинга. Его черновики не попадают в очередь автоматически.

Перед выпуском Марка сверить [закрытый день](MARK_MONTH.md#выпуск). Публикация сама не меняет Core.

## Как это работает

1. **Тексты** лежат в [SEASON_QUEUE.md](SEASON_QUEUE.md): раздел на каждый день, формула мини-драмы и журнал цифр там же.
2. **Очередь** — черновики в `feed_posts` с `feed_system_story_metadata.autopost_queued = true`. Поставить в очередь:
   - `pnpm season:queue --api` — через `POST /api/internal/feed/system-story` с `story.autopost: true`;
   - или `pnpm season:queue --sql=<migration>`, если API недоступен из облака (так загружены дни 2–8: миграция `20261202161000_season_queue_days_2_8.sql`).
   Уже опубликованный пост очередь никогда не трогает. Черновик с тем же днём переписывается.
3. **Публикация** идёт прямо в базе: pg_cron `open-abundance-autopost-stories` раз в час (минута 7) вызывает `publish_autopost_stories()`. Для каждой включённой серии, которая сегодня (UTC) ещё не выходила и чей час `publish_hour_utc` наступил, публикуется следующий по номеру дня черновик. Vercel для этого не нужен, поэтому нет расхода CPU.
4. **Выключатель** — `feed_autopost_series.enabled`, по умолчанию выключено для `mark_season` и `alina_season`. Час по умолчанию 6 UTC (9:00 по Москве). Включить или поменять час:
   `POST /api/internal/feed/autopost {"seriesKey":"mark_season","enabled":true,"publishHourUtc":6}`.
5. **Запас** — `GET /api/internal/feed/autopost` или `pnpm season:queue --stock`: сколько черновиков в очереди у каждой серии, то есть на сколько дней хватит.

Если очередь опустела, ничего не ломается: серия просто ждёт, пока появится следующий день.

## Пополнение запаса

Ежедневная процедура (docs/DAILY_PROCEDURE.md, раздел «Запас реалити») проверяет запас. Если у серии осталось меньше 4 дней, Claude дописывает следующие дни в SEASON_QUEUE.md по сюжету из SEASON_30_DAYS.md, сверяет цифры с журналом, проверяет `pnpm test:season-queue`, ставит в очередь и пишет в итог дня, что добавлено.

## Картинки

Пост без картинки выходит как текстовая история. Промпт обложки лежит под каждым постом. Картинку можно добавить и после выхода: загрузить через `POST /api/internal/media/upload` и повторить вызов system-story с `coverUrl` (статус поста не меняется, если не передать `autopost`).

## Что не автоматизировано

Комментарии ИИ-персонажей под постами и анонсы в Telegram. Их можно добавить следующим шагом.

## Обложки на 21–28-й дни обоих реалити

Дни 21–26 привязаны к записям в ленте. На дни 27–28 подготовлены изображения в R2. При постановке текстов через `season:queue` с `--api` или `--sql` они подставляются из `reservedCovers` в [seasonQueue.ts](../../lib/seasonQueue.ts). Перед постановкой проверьте соответствие сюжету. День 27 — Марк проверяет правку меню, Алина снимает в кафе. День 28 — общая съёмка в мастерской, в кадре один Марк за ремонтом колеса самоката. Если сцена изменилась, замените ссылку и обе подписи в резерве.

Для сохранения внешности героев брать из R2 обложки Алины за дни 10, 7 и 18, Марка за дни 2, 5 и 16. Для Алины основной портрет — разговор в белой студии в день 10.

### English editions of the two reality series

Keep the Russian original on the existing post. For each new episode supply the English body alongside it (locale `en` in `feed_post_translations`, same post ID, English author name) and append the English headline at the corresponding season day in `lib/mentorTitles.ts`. Preserve the narrator’s voice, dates, amounts and qualifications. Verify the Russian and English feed and the original-text disclosure before release. Missing translations fall back to Russian. Never duplicate a post or advance its publication time for translation.

For a video episode, attach the preview image and one video to the same post. The image is the video poster in the reader and remains available to the grid. Check full screen and return on mobile.
