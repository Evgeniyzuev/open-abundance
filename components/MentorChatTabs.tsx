"use client";
// ru-only-file: the mentors' pages /alina and /mark are in Russian only for now

import { useState } from "react";
import AlinaChat from "@/components/AlinaChat";
import type { AlinaFlow } from "@/lib/alinaMentor";
import type { MentorKey } from "@/lib/mentors";

/** The mentor's two conversations (docs/mentors/SERVICE_FUNNEL.md): the free review of a situation and «Смелые 20 минут». */
export default function MentorChatTabs({ mentorKey }: { mentorKey: MentorKey }) {
  const [flow, setFlow] = useState<AlinaFlow>("review");
  return (
    <>
      <div className="alina-chat-tabs" role="tablist">
        <button type="button" role="tab" aria-selected={flow === "review"} className={flow === "review" ? "active" : ""} onClick={() => setFlow("review")}>Разобрать ситуацию</button>
        <button type="button" role="tab" aria-selected={flow === "brave"} className={flow === "brave" ? "active" : ""} onClick={() => setFlow("brave")}>Смелые 20 минут</button>
      </div>
      <AlinaChat key={flow} locale="ru" mentorKey={mentorKey} flow={flow} />
    </>
  );
}
