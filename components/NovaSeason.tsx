"use client";
import { useEffect, useState } from "react";
import { ChevronDown, LockKeyhole, Sparkles, Check } from "lucide-react";
import {
  focuses,
  seasonChapters,
  canOpen,
  suggested,
  type Focus,
  type SeasonQuest,
} from "../lib/novaSeason";
import styles from "./NovaSeason.module.css";

export default function NovaSeason({
  owner,
  rows,
  locale,
  onOpen,
  onNova,
}: {
  owner: string;
  rows: SeasonQuest[];
  locale: string;
  onOpen: (id: string) => void;
  onNova: () => void;
}) {
  const l = (ru: string, en: string) => (locale === "ru" ? ru : en);
  const key = "oa:season:1:" + owner;
  const [focus, setFocus] = useState<Focus>("personal");
  const [later, setLater] = useState<string[]>([]);
  const [selected, select] = useState<number | null>(null);
  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(key) ?? "{}");
      if (focuses.includes(saved.focus)) setFocus(saved.focus);
      if (Array.isArray(saved.later))
        setLater(saved.later.filter((id: unknown) => typeof id === "string"));
    } catch {
      /* Storage is optional. */
    }
  }, [key]);
  function save(value: Focus, ids: string[]) {
    setFocus(value);
    setLater(ids);
    try {
      localStorage.setItem(key, JSON.stringify({ focus: value, later: ids }));
    } catch {
      /* Session only. */
    }
  }
  const names = {
    personal: l("Для себя", "Personal"),
    creator: l("Автор", "Creator"),
    developer: l("Разработчик", "Developer"),
    designer: l("Дизайнер", "Designer"),
    mentor: l("Наставник", "Mentor"),
    organizer: l("Организатор", "Organizer"),
  };
  const tips = {
    personal: l(
      "Что хочется изменить в обычном дне? Попроси Нову предложить маленький эксперимент.",
      "Ask Nova for a small experiment to improve an ordinary day.",
    ),
    creator: l(
      "Расскажи о том, что попробовал с ИИ. В студии можно собрать ролик со своей ссылкой.",
      "Share what you tried with AI. Make a clip with your link in the studio.",
    ),
    developer: l(
      "Найди неудобный момент в приложении и покажи, как его воспроизвести.",
      "Find a snag in the app and show how to reproduce it.",
    ),
    designer: l(
      "Покажи один экран до и после улучшения. Что стало проще?",
      "Show a screen before and after a change. What got easier?",
    ),
    mentor: l(
      "Помоги кому-нибудь решиться на первый шаг. Спроси, что сработало.",
      "Help someone take a first step. Ask what worked.",
    ),
    organizer: l(
      "Собери людей вокруг одной задачи и договорись, кто за что отвечает.",
      "Bring people together for one task and agree on responsibilities.",
    ),
  };
  const titles = [
    l("Первые шаги", "First steps"),
    l("Моё дело", "My direction"),
    l("Первые продажи", "First sales"),
    l("Рост вместе", "Growing together"),
  ];
  const hints = [
    l(
      "Выбери желание, ради которого захочется вернуться завтра.",
      "Pick a wish worth coming back for tomorrow.",
    ),
    tips[focus],
    l(
      "Что ты можешь сделать для другого человека? Если продажи пока не интересны, переходи к любой другой главе.",
      "What could you do for someone else? Feel free to skip sales.",
    ),
    l(
      "С кем было бы интереснее идти к цели? Обсуди один общий шаг.",
      "Who would you enjoy teaming up with? Agree on one step together.",
    ),
  ];
  const chapters = seasonChapters(rows, focus);
  const all = chapters.flat();
  if (!all.length) return null;
  const done = (q: SeasonQuest) => q.user_challenge_status === "completed";
  const count = (list: SeasonQuest[]) => list.filter(done).length;
  const next = suggested(all, later);
  const index =
    selected ?? (next ? chapters.findIndex((c) => c.includes(next)) : 0);
  const list = chapters[index];
  const pick = suggested(list, later);
  const title = (q: SeasonQuest) => q.title[locale] || q.title.en || q.title.ru;
  function reason(q: SeasonQuest) {
    const r = q.access_reasons ?? [];
    if (r.includes("core_level"))
      return l("Core от уровня ", "Core level ") + q.difficulty_level;
    if (q.quests_missing)
      return (
        l("Ещё заданий до открытия — ", "More quests to unlock — ") +
        q.quests_missing
      );
    if (r.includes("humanity"))
      return l(
        "Нужно подтверждение человечности",
        "Human verification required",
      );
    if (r.includes("first_result"))
      return l("Нужен первый результат", "First result required");
    if (r.includes("prerequisite"))
      return l(
        "Сначала выполни связанное задание",
        "Complete the prerequisite first",
      );
    return l("Пока недоступно", "Locked");
  }
  return (
    <details className={styles.card}>
      <summary>
        <Sparkles size={19} />
        <span>
          {l("Сезон 1 с Новой", "Season 1 with Nova")}
          <small>{l("Новая жизнь с ИИ", "A new life with AI")}</small>
        </span>
        <b>
          {count(all)}/{all.length}
        </b>
        <ChevronDown size={18} />
      </summary>
      <progress
        value={count(all)}
        max={all.length}
        aria-label={l("Выполнено", "Completed")}
      />
      <p>
        {l(
          "Начни с любой главы. Задания можно отложить и вернуть. Направление меняет подборку второй главы.",
          "Start anywhere. Defer tasks and bring them back anytime. Your focus changes chapter two.",
        )}
      </p>
      <div className={styles.options}>
        {focuses.map((f) => (
          <button
            type="button"
            key={f}
            aria-pressed={focus === f}
            onClick={() => {
              save(f, later);
              select(1);
            }}
          >
            {names[f]}
          </button>
        ))}
      </div>
      <div className={styles.grid}>
        {chapters.map((c, i) => (
          <button
            type="button"
            key={i}
            aria-pressed={index === i}
            onClick={() => select(i)}
          >
            {i + 1}. {titles[i]}{" "}
            <small>
              {count(c)}/{c.length}
            </small>
          </button>
        ))}
      </div>
      <p>{hints[index]}</p>
      {index === 1 && focus === "creator" && (
        <a href="/studio">{l("Открыть студию", "Open studio")}</a>
      )}
      {pick ? (
        <small>{l("Нова предлагает", "Nova suggests")}</small>
      ) : (
        <p>
          {list.length && count(list) === list.length
            ? l("Глава пройдена!", "Chapter complete!")
            : l(
                "Пока нет рекомендаций. Можно вернуться к отложенным или выбрать другую главу.",
                "No suggestions right now. Revisit deferred tasks or try another chapter.",
              )}
        </p>
      )}
      {[...(pick ? [pick] : []), ...list.filter((q) => q !== pick)].map((q) => {
        const deferred = later.includes(q.id);
        return (
          <div key={q.id} className={styles.row}>
            {done(q) ? (
              <>
                <Check size={18} />
                <span>{title(q)}</span>
              </>
            ) : canOpen(q) ? (
              <>
                <button
                  type="button"
                  className={q === pick ? styles.primary : styles.link}
                  onClick={() => onOpen(q.id)}
                >
                  {title(q)} ›
                </button>
                <button
                  type="button"
                  aria-label={
                    (deferred
                      ? l("Вернуть", "Restore")
                      : l("Отложить", "Defer")) +
                    " " +
                    title(q)
                  }
                  onClick={() =>
                    save(
                      focus,
                      deferred
                        ? later.filter((id) => id !== q.id)
                        : [...later, q.id],
                    )
                  }
                >
                  {deferred ? l("Вернуть", "Restore") : l("Отложить", "Defer")}
                </button>
              </>
            ) : (
              <>
                <LockKeyhole size={15} />
                <span>
                  {title(q)}
                  <small>{reason(q)}</small>
                </span>
              </>
            )}
          </div>
        );
      })}
      <button type="button" className={styles.link} onClick={onNova}>
        {l("Спросить Нову", "Ask Nova")}
      </button>
    </details>
  );
}
