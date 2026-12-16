"use client";

import { useCallback, useEffect, useState } from "react";
import { useUserContext } from "./UserProvider";
import type { ProjectMemory, ProjectStatus } from "@/lib/projectCycle";
import { fetchWithSupabaseAuth } from "@/lib/supabaseAuthFetch";

const api = "/api/internal/coordinator/recommendations";
type Entry = {
  id: string;
  created_at: string;
  status: ProjectStatus;
  title: string;
  rationale: string;
  expected_effect: string;
  payload: ProjectMemory;
};

export default function ProjectJournal() {
  const { t, locale } = useUserContext();
  const [entries, setEntries] = useState<Entry[]>([]);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const refresh = useCallback(async () => {
    setBusy(true);
    try {
      const response = await fetchWithSupabaseAuth(
        api + "?status=project",
        { cache: "no-store" },
        { authRequired: true }
      );
      if (!response.ok) throw new Error();
      setEntries((await response.json()).items);
      setFailed(false);
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  }, []);
  useEffect(() => {
    void refresh();
  }, [refresh]);

  async function decide(id: string, status: ProjectStatus) {
    setBusy(true);
    try {
      const response = await fetchWithSupabaseAuth(
        api,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ id, status, note })
        },
        { authRequired: true }
      );
      if (!response.ok) throw new Error();
      setNote("");
      await refresh();
    } catch {
      setFailed(true);
      setBusy(false);
    }
  }

  return (
    <section>
      <h3>{t("project.log")}</h3>
      {failed && <p role="alert">{t("social.feed.interactionError")}</p>}
      {!entries.length && !busy && !failed && <p>{t("operator.coordinator.empty")}</p>}
      {entries.map((item) => {
        const pending = item.status === "proposed" || item.status === "approved";
        const { journal, baseline, review } = item.payload;
        const actions: Exclude<ProjectStatus, "proposed">[] =
          item.status === "approved" ? ["done", "expired"] : ["approved", "rejected"];
        return (
          <details key={item.id} open={pending || undefined} style={{ marginBlock: 12 }}>
            <summary>
              {new Date(item.created_at).toLocaleDateString(locale)} · {item.title} · {t(`project.${item.status}`)}
            </summary>
            <p>{item.rationale}</p>
            <p>{item.expected_effect}</p>
            <small>{t("project.baseline", { ...baseline })}</small>
            {journal.map((d) => (
              <p key={d.at}>
                {new Date(d.at).toLocaleDateString(locale)} · {t(`project.${d.status}`)} {d.note}
              </p>
            ))}
            {item.status === "done" && <p>{review?.finding ?? t("project.wait")}</p>}
            {pending && (
              <>
                <textarea
                  value={note}
                  maxLength={500}
                  placeholder={t("project.note")}
                  aria-label={t("project.note")}
                  style={{ width: "100%", fontSize: "1rem" }}
                  onChange={(event) => setNote(event.target.value)}
                />
                {actions.map((action) => (
                  <button
                    key={action}
                    type="button"
                    className="secondary-button"
                    disabled={busy}
                    onClick={() => void decide(item.id, action)}
                  >
                    {t(`project.action.${action}`)}
                  </button>
                ))}
              </>
            )}
          </details>
        );
      })}
      <button className="text-button" type="button" disabled={busy} onClick={() => void refresh()}>
        {t("project.refresh")}
      </button>
    </section>
  );
}
