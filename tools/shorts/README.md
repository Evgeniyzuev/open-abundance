# Шаблон коротких видео OA

Сценарий JSON на входе, вертикальное mp4 1080×1920 на выходе. Всё работает без сети и платных сервисов.

## Что внутри
- `make_short.py`: рендер. Тетрадный лист, карандашные рисунки, которые рисуются на глазах и слегка «дрожат» (эффект от руки), крупные слова с подскоком и маркером, переписка в телефоне, счётчик, субтитры, лёгкий наезд камеры.
- Звук: озвучка Vosk TTS (модель `vosk-model-tts-ru-0.9-multi`, Apache 2.0, мужские голоса speaker 3 и 4, женские 0–2) или Piper (`ru_RU-denis-medium` / `ru_RU-dmitri-medium`, датасет CC0), процедурная музыка (бочка, хэт, щипки, пэд), звуки карандаша, «поп», «динь», тиканье, «бойнг». Музыка приглушается под голос.
- `scenarios/mark_17_messages.json`: пример по сцене Марка из `docs/mentors/SEASON_QUEUE.md`.
- `fonts/`: Rubik и Caveat (обе OFL, с кириллицей).

## Установка
```
pip install pillow numpy vosk-tts "tokenizers<0.22" piper-tts
# ffmpeg должен быть в системе
mkdir -p voices && cd voices
# Vosk (основной голос, ~780 МБ; при обрыве докачать с curl -C -)
curl -L -C - -o m.zip https://alphacephei.com/vosk/models/vosk-model-tts-ru-0.9-multi.zip && unzip m.zip && rm m.zip
# Piper (запасной)
curl -LO https://huggingface.co/rhasspy/piper-voices/resolve/main/ru/ru_RU/denis/medium/ru_RU-denis-medium.onnx
curl -LO https://huggingface.co/rhasspy/piper-voices/resolve/main/ru/ru_RU/denis/medium/ru_RU-denis-medium.onnx.json
```

## Запуск
```
python3 make_short.py scenarios/mark_17_messages.json out/mark.mp4
python3 make_short.py scenarios/mark_17_messages.json out/preview --preview   # по кадру на сцену, за секунды
```

## Как писать сценарий
- Голос задаётся в корне сценария: `engine` (vosk или piper), `voice`, `speaker`, `speech_rate` (Vosk, 1.15 = бодрее), `length_scale` и `noise_scale` (Piper), `pitch` (1.03 = чуть ярче без ускорения).
- `say` идёт в субтитры, `say_tts` (необязательно) в голос: латиницу пишем русскими буквами («Оупэн Аб+андэнс»), ударение ставим `+` перед гласной (Vosk).
- `scenes[]`: у каждой сцены `say` (текст озвучки и субтитров), `min_dur`, `elements[]`. Длина сцены = max(min_dur, длина голоса + хвост).
- Элементы, время `at` в секундах от начала сцены, координаты `x`, `y` от 0 до 1:
  - `text`: `style` big или hand, `size`, `marker`, `color`, `rot`, `max_w`.
  - `doodle`: `shape` laptop, phone, cup, arrow, arrow_down, cross, circle, underline, person, sparks, divider, sweat, или свои `strokes` (ломаные в квадрате −0.5…0.5); `draw` = сколько секунд рисуется.
  - `chat`: сообщения по одному, `messages[{text, at, side}]`.
  - `counter`: число бежит `from` → `to`.
  - `label`: плашка. В `overlay` висит весь ролик (кто говорит, «ИИ-герой»).
  - у любого элемента `sfx`: ["boing"], ["ding"] и т.д.
- Безопасная зона: важное держать между y 0.07 и 0.72; низ закрывает интерфейс TikTok/Shorts.

## Правила контента
Без обещаний дохода и сумм, без чужих картинок, музыки и мемных шаблонов-картинок (мем = формат и узнаваемая ситуация, рисуем сами). Марк и Алина помечаются как ИИ-герои.

## Стили
- Тетрадный лист (по умолчанию).
- `"theme": "chalk"`: школьная доска, мел с зерном, маркер становится жёлтым подчёркиванием. Пример: `scenarios/money_chalk.json`.
- 3D-фон с одной непрерывной камерой (Three.js): пример `scenarios/dream_job_3d.json` + `bg3d/dream_job.html`.
  ```
  python3 make_short.py scenarios/dream_job_3d.json out/dream_job_timeline.json --timeline   # тайминг сцен по голосу
  node bg3d/render.mjs bg3d/dream_job.html out/dream_job_timeline.json out/frames_dream_job  # кадры, ~1,5 мин
  python3 make_short.py scenarios/dream_job_3d.json out/dream_job_3d.mp4                     # текст, голос, звук поверх
  ```
  Для быстрой раскадровки: `--every 30 --scale 0.5`. Нужны `pnpm install` (three) и Playwright с Chromium.
- `--preview` сохраняет по 3 кадра на сцену и `contact_sheet.png`: смотреть раскадровку до финального рендера.
- Голос кэшируется в `out/tts_cache`, поэтому тайминг 3D совпадает с озвучкой.
