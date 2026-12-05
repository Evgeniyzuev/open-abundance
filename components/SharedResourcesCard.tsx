"use client";

import { useCallback, useEffect, useState } from "react";
import { Package } from "lucide-react";
import { useUserContext } from "@/components/UserProvider";
import { RESOURCE_KINDS, RESOURCE_MODES, RESOURCE_TITLE_MAX, resourcesUi, type DailyPair, type ResourceKind, type ResourceMode, type ResourceView } from "@/lib/sharedResources";
import { fetchWithSupabaseAuth } from "@/lib/supabaseAuthFetch";
import { trackProductEvent } from "@/lib/productAnalytics";

type Data = { available: boolean; consent: boolean; mine: ResourceView[]; others: ResourceView[]; pair?: DailyPair | null };

/**
 * «Что у меня простаивает» (docs/SETTLEMENT_LAYER_AND_RESILIENCE.md 2.3): the person lists idle things, time, skills,
 * space and rides with a mode (give, lend, sell, swap); members see the items without names and ask through Nova,
 * which asks the owner first. Hidden until the migration is applied.
 */
export default function SharedResourcesCard({ active }: { active: boolean }) {
  const { user, locale } = useUserContext();
  const ui = resourcesUi(locale);
  const [data, setData] = useState<Data | null>(null);
  const [title, setTitle] = useState("");
  const [kind, setKind] = useState<ResourceKind>("thing");
  const [mode, setMode] = useState<ResourceMode>("lend");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [asked, setAsked] = useState<Set<string>>(new Set());
  const userId = user?.id ?? null;

  const load = useCallback(async () => {
    const response = await fetchWithSupabaseAuth("/api/resources", { cache: "no-store" }, { authRequired: true }).catch(() => null);
    if (response?.ok) setData(await response.json() as Data);
  }, []);

  useEffect(() => { if (active && userId) void load(); }, [active, userId, load]);

  // The pair is shown once per load; count it so the summary can tell how often Nova finds one.
  const pairKey = data?.pair ? `${data.pair.kind}:${data.pair.resource.id}` : null;
  useEffect(() => { if (pairKey) trackProductEvent("resource_pair_shown", { kind: pairKey.split(":")[0] }); }, [pairKey]);

  if (!user || !data?.available) return null;

  async function send(method: "POST" | "PATCH", body: Record<string, unknown>): Promise<{ ok: boolean; problem?: string }> {
    setBusy(true); setMessage(null);
    try {
      const response = await fetchWithSupabaseAuth("/api/resources", { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }, { authRequired: true });
      const payload = await response.json().catch(() => ({})) as { problem?: string };
      if (response.ok) await load();
      return { ok: response.ok, problem: payload.problem };
    } catch {
      return { ok: false };
    } finally {
      setBusy(false);
    }
  }

  async function add() {
    const result = await send("POST", { title, kind, mode });
    if (result.ok) { setTitle(""); return; }
    setMessage(result.problem === "contacts" ? ui.errorContacts : result.problem === "length" ? ui.errorLength : result.problem === "limit" ? ui.errorLimit : ui.error);
  }

  async function ask(item: ResourceView) {
    setBusy(true); setMessage(null);
    try {
      const body = ui.askText.replace("{title}", item.title).replace("{mode}", ui.mode[item.mode]);
      const response = await fetchWithSupabaseAuth("/api/nova/requests", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ kind: "help", body, resourceId: item.id }) }, { authRequired: true });
      const payload = await response.json().catch(() => ({})) as { error?: string };
      if (response.ok) {
        setAsked((current) => new Set(current).add(item.id));
        setMessage(ui.asked);
        trackProductEvent("resource_asked", { kind: item.kind, mode: item.mode });
        window.dispatchEvent(new CustomEvent("oa:nova-requests-changed"));
      } else setMessage(payload.error ?? ui.error);
    } catch {
      setMessage(ui.error);
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="home-card shared-resources-card" aria-labelledby="shared-resources-title">
      <span className="home-card-label"><Package size={14} aria-hidden="true" />{ui.label}</span>
      {data.pair ? (
        <div className="shared-resources-pair">
          <strong>{ui.pairLabel}</strong>
          {data.pair.kind === "get" ? (
            <>
              <p>{ui.pairGet.replace("{need}", clip(data.pair.because)).replace("{title}", data.pair.resource.title).replace("{mode}", ui.mode[data.pair.resource.mode])}</p>
              <button className="task-done-primary-button" disabled={busy || asked.has(data.pair.resource.id)} type="button" onClick={() => void ask(data.pair!.resource)}>{ui.ask}</button>
            </>
          ) : (
            <>
              <p>{ui.pairGive.replace("{request}", clip(data.pair.requestText)).replace("{title}", data.pair.resource.title)}</p>
              <button className="task-done-primary-button" type="button" onClick={() => { trackProductEvent("resource_pair_give_open", {}); document.querySelector(".nova-requests-card")?.scrollIntoView({ behavior: "smooth", block: "start" }); }}>{ui.pairGiveAction}</button>
            </>
          )}
        </div>
      ) : null}
      <h3 id="shared-resources-title">{ui.title}</h3>
      <p>{ui.lead}</p>

      <div className="shared-resources-form">
        <input
          aria-label={ui.title}
          maxLength={RESOURCE_TITLE_MAX}
          placeholder={ui.placeholder}
          type="text"
          value={title}
          onChange={(event) => setTitle(event.target.value)}
        />
        <div className="chips">
          {RESOURCE_KINDS.map((value) => (
            <button aria-pressed={kind === value} className="chip" key={value} type="button" onClick={() => setKind(value)}>{ui.kind[value]}</button>
          ))}
        </div>
        <div className="chips">
          {RESOURCE_MODES.map((value) => (
            <button aria-pressed={mode === value} className="chip" key={value} type="button" onClick={() => setMode(value)}>{ui.mode[value]}</button>
          ))}
        </div>
        <button className="task-done-primary-button" disabled={busy || title.trim().length < 2} type="button" onClick={() => void add()}>{ui.add}</button>
      </div>

      {data.mine.length ? (
        <ul className="shared-resources-list">
          {data.mine.map((item) => (
            <li key={item.id}>
              <span><strong>{item.title}</strong> · {ui.kind[item.kind]} · {ui.mode[item.mode]}{item.status === "paused" ? ` · ${ui.paused}` : ""}</span>
              <span className="shared-resources-actions">
                <button className="text-button" disabled={busy} type="button" onClick={() => void send("PATCH", { id: item.id, status: item.status === "paused" ? "active" : "paused" })}>{item.status === "paused" ? ui.resume : ui.pause}</button>
                <button className="text-button" disabled={busy} type="button" onClick={() => void send("PATCH", { id: item.id, status: "done" })}>{ui.done}</button>
              </span>
            </li>
          ))}
        </ul>
      ) : null}
      {data.mine.length && !data.consent ? <p className="nova-request-note">{ui.consent}</p> : null}

      <h3>{ui.othersTitle}</h3>
      {data.others.length ? (
        <ul className="shared-resources-list">
          {data.others.map((item) => (
            <li key={item.id}>
              <span><strong>{item.title}</strong> · {ui.kind[item.kind]} · {ui.mode[item.mode]}</span>
              <button className="secondary-button" disabled={busy || asked.has(item.id)} type="button" onClick={() => void ask(item)}>{ui.ask}</button>
            </li>
          ))}
        </ul>
      ) : <p>{ui.othersEmpty}</p>}
      {message ? <small role="status">{message}</small> : null}
    </section>
  );
}

function clip(text: string, length = 90): string {
  const clean = text.replace(/\s+/g, " ").trim();
  return clean.length > length ? `${clean.slice(0, length - 1)}…` : clean;
}
