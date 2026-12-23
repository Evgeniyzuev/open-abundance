"use client";

import { OPEN_OPERATOR_EVENT, OPEN_OPERATOR_KEY } from "@/lib/operatorOpen";
import { ShieldCheck } from "lucide-react";
import dynamic from "next/dynamic";
import { useEffect, useState } from "react";
import { useUserContext } from "@/components/UserProvider";
import { fetchWithSupabaseAuth } from "@/lib/supabaseAuthFetch";

// The console is a separate chunk that is downloaded only for operators.
const OperatorConsole = dynamic(() => import("@/components/OperatorConsole"), { ssr: false });

/**
 * Hidden entry to the operator console. It renders nothing for ordinary users: the
 * access check returns 404 for them, so no button, text or route hints that the
 * console exists. Operators get a tile in the profile action row; `?operator=1` also opens it
 * while the profile tab is shown.
 */
export default function OperatorEntry() {
  const { user, t } = useUserContext();
  const [allowed, setAllowed] = useState(false);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!user) {
      setAllowed(false);
      return;
    }
    let cancelled = false;
    void (async () => {
      try {
        const response = await fetchWithSupabaseAuth("/api/internal/operator/access", { cache: "no-store" }, { authRequired: true });
        if (cancelled || !response.ok) return;
        setAllowed(true);
        let asked = false;
        try { asked = window.localStorage.getItem(OPEN_OPERATOR_KEY) === "1"; window.localStorage.removeItem(OPEN_OPERATOR_KEY); } catch { /* storage off */ }
        if (asked || new URLSearchParams(window.location.search).get("operator") === "1") setOpen(true);
      } catch {
        // Ordinary users and offline sessions simply see nothing.
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [user]);

  useEffect(() => {
    if (!allowed) return;
    const show = () => {
      try { window.localStorage.removeItem(OPEN_OPERATOR_KEY); } catch { /* storage off */ }
      setOpen(true);
    };
    window.addEventListener(OPEN_OPERATOR_EVENT, show);
    return () => window.removeEventListener(OPEN_OPERATOR_EVENT, show);
  }, [allowed]);

  if (!allowed) return null;
  return (
    <>
      <button className="profile-action-button" type="button" aria-label={t("operator.open")} title={t("operator.open")} aria-expanded={open} onClick={() => setOpen(true)}>
        <ShieldCheck size={18} />
        <span>{t("profile.actions.operator")}</span>
      </button>
      {open ? <OperatorConsole onClose={() => setOpen(false)} /> : null}
    </>
  );
}
