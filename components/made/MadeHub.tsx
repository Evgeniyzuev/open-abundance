"use client";

import { useState } from "react";
import { Clapperboard, Feather, ImageIcon, Sparkles } from "lucide-react";
import { MADE_TEXT, madeLang } from "@/lib/aiMade";
import { OPEN_AI_PROMPT_EVENT } from "@/lib/noteAiClient";
import { trackProductEvent } from "@/lib/productAnalytics";
import Orders from "./Orders";
import PostcardMaker from "./PostcardMaker";
import VideoExamples from "./VideoExamples";
import s from "./made.module.css";

type Panel = "postcard" | "video" | null;

const POEM_PROMPT = {
  ru: "Напиши короткий стих-поздравление. Кому: … Повод: … Что важно упомянуть: …",
  en: "Write a short greeting poem. To: … Occasion: … What to mention: …"
};
const HUB = {
  sub: { ru: "Открытки, стихи и видео для тебя и близких", en: "Postcards, poems and videos for you and the people you love" },
  postcard: { ru: "Открытка", en: "Postcard" },
  poem: { ru: "Стих с Новой", en: "Poem with Nova" },
  video: { ru: "Видео", en: "Video" },
  videoSoon: { ru: "Скоро сделаем видео по заказу. Вот что уже умеем:", en: "Videos to order are coming. Here is what we already make:" }
};

/**
 * «Сделает ИИ» at the top of the Market (docs/CONTENT_ON_DEMAND_PLAN.md): the free postcard opens right here inside the
 * app, the poem opens Nova with a ready request, the video shows real OA clips. The public page /made stays for guests
 * and links. Ordering by prompt (Orders) shows only to people let into the test.
 */
export default function MadeHub({ locale }: { locale: string }) {
  const lang = madeLang(locale);
  const [panel, setPanel] = useState<Panel>(null);
  const toggle = (next: Exclude<Panel, null>) => {
    setPanel((current) => (current === next ? null : next));
    trackProductEvent("made_hub_opened", { panel: next });
  };

  return (
    <section className={s.hub} id="made">
      <div className={s.hubHead}>
        <Sparkles size={20} />
        <div>
          <strong>{MADE_TEXT.title[lang]}</strong>
          <small>{HUB.sub[lang]}</small>
        </div>
      </div>
      <div className={s.hubTiles}>
        <button type="button" aria-pressed={panel === "postcard"} onClick={() => toggle("postcard")}>
          <ImageIcon size={20} />
          <span>{HUB.postcard[lang]}</span>
          <small>{MADE_TEXT.free[lang]}</small>
        </button>
        <button
          type="button"
          onClick={() => {
            trackProductEvent("made_poem_ask_nova", { lang, from: "market" });
            window.dispatchEvent(new CustomEvent(OPEN_AI_PROMPT_EVENT, { detail: { text: POEM_PROMPT[lang] } }));
          }}
        >
          <Feather size={20} />
          <span>{HUB.poem[lang]}</span>
          <small>{MADE_TEXT.free[lang]}</small>
        </button>
        <button type="button" aria-pressed={panel === "video"} onClick={() => toggle("video")}>
          <Clapperboard size={20} />
          <span>{HUB.video[lang]}</span>
          <small>{MADE_TEXT.soon[lang]}</small>
        </button>
      </div>
      {panel === "postcard" ? <PostcardMaker lang={lang} /> : null}
      {panel === "video" ? (
        <div className={s.hubPanel}>
          <p>{HUB.videoSoon[lang]}</p>
          <VideoExamples lang={lang} />
        </div>
      ) : null}
      <Orders lang={lang} />
    </section>
  );
}
