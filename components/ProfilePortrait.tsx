import type { ReactNode } from "react";
import { Triangle, UserRound } from "lucide-react";
import { mentorLevel } from "./ProfileGrowth";
import type { Mentor } from "@/lib/mentors";

type PortraitProps = {
  name: string;
  photo?: string | null;
  position?: string;
  level?: number;
  label?: string;
  subtitle?: string;
  children?: ReactNode;
};

export function ProfilePortrait({ name, photo, position, level, label, subtitle, children }: PortraitProps) {
  return (
    <header className="oa-portrait">
      {photo ? <img alt="" src={photo} style={{ objectPosition: position }} /> : <UserRound size={55} aria-hidden="true" />}
      {children}
      <div className="oa-identity">
        <h1>
          <span>{name}</span>
          {level !== undefined ? (
            <span className="oa-level" aria-label={label} title={label}>
              <Triangle size={13} fill="currentColor" strokeWidth={1} aria-hidden="true" />
              {level}
            </span>
          ) : null}
        </h1>
        {subtitle ? <span>{subtitle}</span> : null}
      </div>
    </header>
  );
}

export function MentorPortrait({
  mentor,
  days,
  ru = true,
  children,
}: {
  mentor: Mentor;
  days: number[];
  ru?: boolean;
  children?: ReactNode;
}) {
  const level = mentorLevel(days);
  const role = ru ? (mentor.key === "mark" ? "ИИ-наставник" : "ИИ-наставница") : "AI mentor";
  return (
    <ProfilePortrait
      name={mentor.name[ru ? "ru" : "en"]}
      level={level}
      label={level === undefined ? undefined : (ru ? "Уровень " : "Level ") + level}
      photo={mentor.coverUrl}
      position={mentor.key === "mark" ? "50% 40%" : "50% 16%"}
      subtitle={`@${mentor.key} · ${role}`}
    >
      {children}
    </ProfilePortrait>
  );
}
