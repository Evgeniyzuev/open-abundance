"use client";

import { useEffect, useState } from "react";
import { ArrowRight, Hammer, HeartHandshake, Lightbulb, Users, Compass } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import HelpProfileCard from "@/components/HelpProfileCard";
import NovaRequestsCard from "@/components/NovaRequestsCard";
import SharedResourcesCard from "@/components/SharedResourcesCard";
import ProjectTasksBoard from "@/components/ProjectTasksBoard";
import TaskFeedReview from "@/components/TaskFeedReview";
import { useUserContext } from "@/components/UserProvider";
import { CREATE_ROLE_KEY, CREATE_ROLES, createUi, isCreateRoleId, roleText, type CreateRole, type CreateRoleId } from "@/lib/createRoles";
import { trackProductEvent } from "@/lib/productAnalytics";

const ROLE_ICON: Record<CreateRoleId, LucideIcon> = { creator: Lightbulb, guide: Compass, organizer: Users, builder: Hammer };

/**
 * «Создавать» in Тропы (docs/COORDINATION_LAYER_PLAN.md, weeks 1-2): four roles with one first step each, then the
 * «Нужно / Могу» board, built from the help tags and «Просьба через Нову» that already exist.
 */
export default function CreateHub({ active, onOpenScreen }: { active: boolean; onOpenScreen: (screen: string) => void }) {
  const { locale, user } = useUserContext();
  const [role, setRole] = useState<CreateRoleId | null>(null);
  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(CREATE_ROLE_KEY);
      if (isCreateRoleId(saved)) setRole(saved);
    } catch { /* storage off */ }
  }, []);
  useEffect(() => { if (active) trackProductEvent("create_hub_viewed", { role: role ?? "" }); }, [active]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!user) return null;

  function go(item: CreateRole) {
    setRole(item.id);
    try { window.localStorage.setItem(CREATE_ROLE_KEY, item.id); } catch { /* storage off */ }
    trackProductEvent("create_role_step", { role: item.id });
    if ("screen" in item.target) onOpenScreen(item.target.screen);
    else window.open(item.target.href, "_blank", "noopener,noreferrer");
  }

  return (
    <section className="create-hub" aria-label={createUi("title", locale)}>
      <header className="create-hub-head">
        <h2>{createUi("title", locale)}</h2>
        <p>{createUi("lead", locale)}</p>
      </header>
      <div className="create-roles">
        {CREATE_ROLES.map((item) => {
          const Icon = ROLE_ICON[item.id];
          const chosen = role === item.id;
          return (
            <article className={`create-role home-card${chosen ? " is-chosen" : ""}`} key={item.id}>
              <span className="create-role-icon" aria-hidden="true"><Icon size={20} /></span>
              <div>
                <strong>{roleText(item.title, locale)}</strong>
                {chosen ? <small className="create-role-badge">{createUi("chosen", locale)}</small> : null}
                <p>{roleText(item.about, locale)}</p>
              </div>
              <button className={chosen ? "task-done-primary-button" : "secondary-button"} type="button" onClick={() => go(item)}>
                {roleText(item.step, locale)} <ArrowRight size={16} aria-hidden="true" />
              </button>
            </article>
          );
        })}
      </div>
      <ProjectTasksBoard active={active} />
      <TaskFeedReview active={active} />
      <header className="create-hub-head">
        <h2><HeartHandshake size={20} aria-hidden="true" /> {createUi("board", locale)}</h2>
        <p>{createUi("boardLead", locale)}</p>
      </header>
      <HelpProfileCard defaultOpen />
      <SharedResourcesCard active={active} />
      <NovaRequestsCard active={active} />
    </section>
  );
}
