"use client";
import { useEffect, useState } from "react";
import type { GuideLocale } from "@/lib/guideLocales";
import s from "./OfferDraft.module.css";

const copy = {
  ru: {
    startTask: "Попробовать первое задание в ОА",
    share: "Поделиться конструктором",
    copied: "Ссылка скопирована",
    privacy: "В ссылке только пустой конструктор. Ваш текст останется здесь.",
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
    startTask: "Try a first task in OA",
    share: "Share the offer builder",
    copied: "Link copied",
    privacy: "Only the blank builder is shared. Your text stays here.",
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

export default function OfferDraft({ locale, startPath }: { locale: GuideLocale; startPath: string }) {
  const c = copy[locale];
  const [shared, setShared] = useState(false);
  const [shareResult, setShareResult] = useState("");
  useEffect(() => {
    setShared(new URLSearchParams(location.search).get("via") === "share");
  }, []);
  const campaign = new URLSearchParams(startPath.split("?")[1]);
  if (shared) {
    campaign.set("utm_source", "builder_share");
    campaign.set("utm_campaign", "shared-" + campaign.get("utm_campaign"));
  }
  async function share() {
    const url = location.origin + location.pathname + "?via=share#offer";
    setShareResult("");
    try {
      if (navigator.share) await navigator.share({ title: c.title, url });
      else {
        await navigator.clipboard.writeText(url);
        setShareResult(c.copied);
      }
    } catch (error) {
      if (!(error instanceof Error && error.name === "AbortError")) setShareResult(url);
    }
  }
  const [fields, setFields] = useState(["", "", ""]);
  const [state, setState] = useState<"button" | "done" | "failed">("button");
  const [who, what, when] = fields.map((part, i) => part.trim() || c.examples[i]);
  const text = c.start + " " + who + (locale === "en" ? ", " : " ") + what + " " + when + ". " + c.end;
  return (
    <section className={s.card} id="offer">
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
      <a href={shared ? "/?" + campaign.toString() : startPath}>{c.startTask} →</a>
      <button type="button" className={s.share} onClick={share}>{c.share}</button>
      <small role="status">{shareResult || c.privacy}</small>
    </section>
  );
}
