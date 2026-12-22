"use client";

import Link from "next/link";
import { MENTORS, MENTOR_KEYS } from "@/lib/mentors";
import { trackProductEvent } from "@/lib/productAnalytics";

/**
 * Free offers of the AI mentors in the Market (docs/mentors/SERVICE_FUNNEL.md): the free review of a situation. It is not a
 * listing (a Market listing costs more than zero) but a tile that opens the mentor's chat. The paid product is never
 * shown here: the mentor offers it personally after the review.
 */
export default function FreeMentorOffers() {
  return (
    <div className="free-mentor-offers">
      <strong>Бесплатно</strong>
      <div className="free-mentor-grid">
        {MENTOR_KEYS.map((key) => {
          const mentor = MENTORS[key];
          return (
            <Link key={key} className="free-mentor-tile" href={`${mentor.path}#chat`} onClick={() => trackProductEvent("free_review_tile_opened", { mentor: key })}>
              <img alt="" src={mentor.avatarUrl} />
              <span>
                <strong>Разбор твоей ситуации</strong>
                <small>{mentor.name.ru} · ИИ-наставник · бесплатно</small>
              </span>
            </Link>
          );
        })}
        <Link className="free-mentor-tile" href="/made#postcard" onClick={() => trackProductEvent("made_tile_opened", {})}>
          <span className="free-mentor-emoji" aria-hidden="true">✨</span>
          <span>
            <strong>Открытка от ИИ</strong>
            <small>Сделает ИИ · бесплатно · стихи, видео, сказки</small>
          </span>
        </Link>
      </div>
    </div>
  );
}
