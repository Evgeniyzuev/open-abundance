"use client";
import { useState } from "react";
import type { GuideLocale } from "@/lib/guideLocales";
import s from "./OfferDraft.module.css";

const copy = {
  ru: {
    title: "Соберите первое предложение",
    hint: "Замените примеры своими словами. Текст остаётся в этой вкладке.",
    labels: ["Для кого", "Что сделаю", "Когда будет готово"],
    examples: ["семейных пекарен", "подготовлю пост с меню по фото", "за один вечер"],
    start: "Для",
    end: "Показать пример?",
    button: "Скопировать предложение",
    done: "Скопировано",
    failed: "Выделите текст выше и скопируйте вручную."
  },
  en: {
    title: "Draft your first offer",
    hint: "Replace the examples with your own words. Edits stay in this tab.",
    labels: ["Who is it for?", "What will you do?", "When?"],
    examples: ["local bakeries", "I can turn a menu photo into a social post", "in one evening"],
    start: "For",
    end: "Would you like to see a sample?",
    button: "Copy my offer",
    done: "Copied",
    failed: "Select the text above and copy it manually."
  }
};

export default function OfferDraft({ locale }: { locale: GuideLocale }) {
  const c = copy[locale];
  const [fields, setFields] = useState(["", "", ""]);
  const [state, setState] = useState<"button" | "done" | "failed">("button");
  const [who, what, when] = fields.map((part, i) => part.trim() || c.examples[i]);
  const text = c.start + " " + who + (locale === "en" ? ", " : " ") + what + " " + when + ". " + c.end;
  return (
    <section className={s.card}>
      <h2>{c.title}</h2>
      <small>{c.hint}</small>
      {fields.map((field, i) => (
        <label key={i}>
          {c.labels[i]}
          <input
            maxLength={120}
            value={field}
            autoComplete="off"
            placeholder={c.examples[i]}
            onChange={(event) => {
              setFields(fields.map((f, n) => (n === i ? event.target.value : f)));
              setState("button");
            }}
          />
        </label>
      ))}
      <output>{text}</output>
      <button
        type="button"
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(text);
            setState("done");
          } catch {
            setState("failed");
          }
        }}
      >
        {c[state]}
      </button>
    </section>
  );
}
