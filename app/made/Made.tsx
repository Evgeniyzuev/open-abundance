"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Sparkles, Wind } from "lucide-react";
import { MADE_ITEMS, MADE_TEXT, madeLang, type MadeLang } from "@/lib/aiMade";
import { trackProductEvent } from "@/lib/productAnalytics";
import Orders from "@/components/made/Orders";
import PostcardMaker from "@/components/made/PostcardMaker";
import VideoExamples from "@/components/made/VideoExamples";
import s from "@/components/made/made.module.css";

const LANG_KEY = "openAbundanceLocale";

function initialLang(): MadeLang {
  if (typeof window === "undefined") return "ru";
  const fromQuery = new URLSearchParams(window.location.search).get("lang");
  if (fromQuery) return madeLang(fromQuery);
  try {
    const stored = window.localStorage.getItem(LANG_KEY);
    if (stored) return madeLang(stored);
  } catch {
    /* storage may be unavailable */
  }
  return madeLang(window.navigator.language);
}

export default function Made() {
  const [lang, setLang] = useState<MadeLang>("ru");
  useEffect(() => setLang(initialLang()), []);
  const t = (key: keyof typeof MADE_TEXT) => MADE_TEXT[key][lang];

  return (
    <main className={s.page} lang={lang}>
      <nav className={s.nav}>
        <Link href="/?utm_source=made&utm_medium=made_page">
          <Wind size={22} /> Open Abundance
        </Link>
        <button type="button" className={s.lang} onClick={() => setLang(lang === "ru" ? "en" : "ru")} aria-label="Language">
          {lang === "ru" ? "EN" : "RU"}
        </button>
      </nav>
      <header className={s.hero}>
        <h1>
          <Sparkles size={28} /> {t("title")}
        </h1>
        <p>{t("intro")}</p>
      </header>

      <PostcardMaker lang={lang} />
      <Orders lang={lang} />

      <section className={s.catalog} aria-label={t("title")}>
        {MADE_ITEMS.filter((item) => item.key !== "postcard").map((item) => (
          <article key={item.key} className={s.item}>
            <div className={s.itemHead}>
              <h2>{item.title[lang]}</h2>
              <span className={item.status === "free" ? s.badgeFree : s.badgeSoon}>{item.status === "free" ? t("free") : t("soon")}</span>
            </div>
            <p>{item.what[lang]}</p>
            {item.example.kind === "text" ? (
              <blockquote className={s.example}>
                <small>{t("examples")}</small>
                {item.example.text[lang]}
              </blockquote>
            ) : null}
            {item.example.kind === "videos" ? <VideoExamples lang={lang} /> : null}
            {item.key === "poem" ? (
              <Link
                className={s.secondary}
                href={`/?ask=${encodeURIComponent(lang === "ru" ? "Напиши короткий стих-поздравление. Кому: … Повод: … Что важно упомянуть: …" : "Write a short greeting poem. To: … Occasion: … What to mention: …")}`}
                onClick={() => trackProductEvent("made_poem_ask_nova", { lang })}
              >
                {t("askNova")}
              </Link>
            ) : null}
          </article>
        ))}
      </section>

      <footer className={s.footer}>
        <Link href="/?utm_source=made&utm_medium=made_footer">{t("openApp")}</Link>
      </footer>
    </main>
  );
}
