"use client";

import { useState, useEffect } from "react";
import { useNovaVoice } from "@/components/useNovaVoice";
import { getBrowserSupabaseClient } from "@/lib/supabaseClient";
import s from "./live.module.css";

export default function Live() {
  const [ui, setUI] = useState("ru");
  const [lang, setLang] = useState("en");
  const [goal, setGoal] = useState("");
  const [heard, setHeard] = useState("");
  const [previous, setPrevious] = useState("");
  const [line, setLine] = useState("");
  const [meaning, setMeaning] = useState("");
  const [translation, setTranslation] = useState("");
  const [status, setStatus] = useState(0);
  const t = (ru: string, en: string) => (ui === "ru" ? ru : en);
  useEffect(() => {
    if (new URLSearchParams(location.search).get("lang") === "en") setUI("en");
  }, []);
  const mine = useNovaVoice(true, ui, setGoal);
  const other = useNovaVoice(true, lang, setHeard);
  const busy = status === 1;
  const listening = mine.mode === "listening" || other.mode === "listening";
  const playing = other.mode === "waiting" || other.mode === "speaking";
  function stop() {
    mine.stop();
    other.stop();
  }
  function reset() {
    stop();
    setStatus(0);
    setLine("");
    setMeaning("");
    setTranslation("");
  }
  function mic(isMine: boolean) {
    const voice = isMine ? mine : other;
    return (
      voice.canDictate && (
        <button
          type="button"
          disabled={busy}
          onClick={() => {
            if (voice.mode === "listening") return stop();
            reset();
            voice.dictate(
              t(
                "С согласия участников. Браузер может отправить звук на сервер распознавания. Начать?",
                "Get consent first. Your browser may send audio to a recognition service. Start?",
              ),
            );
          }}
        >
          {voice.mode === "listening"
            ? t("Слушаю · Стоп", "Listening · Stop")
            : t("Диктовать", "Dictate")}
        </button>
      )
    );
  }
  async function draft() {
    reset();
    setStatus(1);
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 30000);
    try {
      const session = (await getBrowserSupabaseClient().auth.getSession()).data
        .session;
      if (!session) return setStatus(401);
      const response = await fetch("/api/ai/secretary", {
        method: "POST",
        signal: controller.signal,
        headers: {
          "Content-Type": "application/json",
          Authorization: "Bearer " + session.access_token,
        },
        body: JSON.stringify({ goal, heard, previous, lang, ui }),
      });
      if (!response.ok) return setStatus(response.status);
      const data = await response.json();
      setLine(data.line);
      setMeaning(data.meaning);
      setTranslation(data.translation);
      setStatus(0);
    } catch {
      setStatus(500);
    } finally {
      clearTimeout(timeout);
    }
  }
  return (
    <main className={s.live} lang={ui}>
      <a href={"/secretary?lang=" + ui}>
        ← {t("Скажи за меня", "Say it for me")}
      </a>
      <h1>{t("Разговор с Алиной", "Talk with Alina")}</h1>
      <p>
        {t(
          "Я помогу подобрать слова. Сначала ты увидишь текст.",
          "I’ll help you find the words. You’ll see the draft first.",
        )}
      </p>
      <section>
        <label>
          {t("Язык собеседника", "Their language")}
          <select
            disabled={busy}
            value={lang}
            onChange={(e) => {
              reset();
              setLang(e.target.value);
              setHeard("");
              setPrevious("");
            }}
          >
            <option value="en">English</option>
            <option value="ru">Русский</option>
          </select>
        </label>
        <div>
          <label htmlFor="goal">{t("Моё поручение", "My request")}</label>
          {mic(true)}
        </div>
        <textarea
          id="goal"
          disabled={busy || listening}
          maxLength={600}
          rows={3}
          value={goal}
          placeholder={t(
            "Узнай, можно ли завтра после обеда постричься до $30",
            "Ask about a haircut tomorrow afternoon for under $30",
          )}
          onChange={(e) => {
            reset();
            setGoal(e.target.value);
          }}
        />
        {!previous &&
          [
            t("Познакомь нас с юмором", "Introduce us playfully"),
            t("Расскажи короткую шутку", "Tell a short joke"),
          ].map((x) => (
            <button
              key={x}
              disabled={busy}
              onClick={() => {
                reset();
                setGoal(x);
              }}
            >
              {x}
            </button>
          ))}
        {previous && (
          <p>
            {t("Моя прошлая фраза", "My previous line")} · {previous}
          </p>
        )}
        <div>
          <label htmlFor="heard">{t("Собеседник", "Their reply")}</label>
          {mic(false)}
        </div>
        <textarea
          id="heard"
          disabled={busy || listening}
          lang={lang}
          maxLength={600}
          rows={2}
          value={heard}
          placeholder={t("Если уже есть ответ", "Optional")}
          onChange={(e) => {
            reset();
            setHeard(e.target.value);
          }}
        />
        <p>
          {t(
            "Спрашивай разрешение перед диктовкой. Можно использовать микрофон клавиатуры. По кнопке ниже ИИ получит поручение, прошлую фразу и ответ.",
            "Ask before dictating. Keyboard dictation also works. The button below sends your request, previous line and their reply to AI.",
          )}
        </p>
        <button
          className={s.primary}
          disabled={busy || listening || !(goal.trim() || heard.trim())}
          onClick={draft}
        >
          {busy
            ? t("Думаю…", "Thinking…")
            : t("Подготовить реплику", "Draft a line")}
        </button>
        {status === 401 ? (
          <a href="/?auth=signin" target="_blank" rel="noopener">
            {t("Войти в ОА и вернуться сюда", "Sign in and return here")}
          </a>
        ) : status === 429 ? (
          <p>{t("Лимит ИИ исчерпан", "AI limit reached")}</p>
        ) : status >= 400 ? (
          <p>
            {t(
              "Не получилось. Проверь длину фраз и попробуй снова.",
              "Check the length and try again.",
            )}
          </p>
        ) : null}
        {(mine.mode === "error" || other.mode === "error") && (
          <p role="alert">
            {t(
              "Проверь доступ к микрофону и звук. Можно ввести текст.",
              "Check microphone access and audio. You can type instead.",
            )}
          </p>
        )}
      </section>
      {(line || meaning || translation) && (
        <section aria-live="polite">
          {translation && (
            <p>
              {t("Ответ собеседника", "They said")} · {translation}
            </p>
          )}
          <label>
            {t("Проверь перед озвучкой", "Review before speaking")}
            <textarea
              rows={4}
              maxLength={600}
              lang={lang}
              value={line}
              onChange={(e) => {
                stop();
                setLine(e.target.value);
                setMeaning("");
              }}
            />
          </label>
          {ui !== lang && meaning && <p>{meaning}</p>}
          {other.canSpeak ? (
            <button
              className={s.primary}
              disabled={!line.trim()}
              onClick={() => (playing ? stop() : other.speak(line))}
            >
              {playing
                ? t("Стоп", "Stop")
                : t("Сказать голосом устройства", "Speak with device voice")}
            </button>
          ) : (
            <p>
              {t(
                "Нет местного голоса. Покажи текст.",
                "No local voice. Show the text.",
              )}
            </p>
          )}
          <button
            disabled={!line.trim()}
            onClick={() => {
              setPrevious(line);
              reset();
              setHeard("");
              document.getElementById("heard")?.focus();
            }}
          >
            {t("Жду ответ собеседника", "Listen for their reply")}
          </button>
        </section>
      )}
      <button
        disabled={busy}
        onClick={() => {
          reset();
          setPrevious("");
          setGoal("");
          setHeard("");
        }}
      >
        {t("Очистить разговор", "Clear conversation")}
      </button>
    </main>
  );
}
