"use client";

import { MADE_VIDEOS, MEDIA_BASE, type MadeLang } from "@/lib/aiMade";
import s from "./made.module.css";

export default function VideoExamples({ lang }: { lang: MadeLang }) {
  return (
    <div className={s.videos}>
      {MADE_VIDEOS.map((video) => (
        <figure key={video.key}>
          <video src={`${MEDIA_BASE}/${video.video}`} poster={`${MEDIA_BASE}/${video.poster}`} controls playsInline preload="none" />
          <figcaption>{video.title[lang]}</figcaption>
        </figure>
      ))}
    </div>
  );
}

