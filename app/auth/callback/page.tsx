"use client";

import { useEffect, useRef, useState } from "react";
import {
  claimReferralAfterAuth,
  claimRegistrationAfterAuth,
  getBrowserSupabaseClient,
  signInWithGoogle,
  storePostAuthReward,
  type AuthMethod
} from "@/lib/supabaseClient";
import { getOrCreateLocalGuest, markLocalGuestClaimed, markPendingReferralClaimed } from "@/lib/guestIdentity";
import { loadMessages, translate, type AppLocale } from "@/lib/i18n";
import { getOnboardingRegistrationLocale } from "@/lib/onboardingContent";
import { trackProductEvent } from "@/lib/productAnalytics";
import { readAcquisitionContext } from "@/lib/acquisition";
import { clearGoogleDirectState, disableGoogleDirectOnThisDevice, readGoogleDirectCallback } from "@/lib/googleDirectSignIn";

export default function AuthCallbackPage() {
  const [locale, setLocale] = useState<AppLocale>("en");
  const [status, setStatus] = useState<"loading" | "error">("loading");
  const [method, setMethod] = useState<AuthMethod>("google");
  const [, setMessagesReady] = useState(false);
  const startedRef = useRef(false);

  useEffect(() => {
    if (startedRef.current) return;
    startedRef.current = true;
    const registrationLocale = getOnboardingRegistrationLocale();
    setLocale(registrationLocale);
    // dictionaries load lazily; without this the error screen showed raw keys
    void loadMessages(registrationLocale).then(() => setMessagesReady(true)).catch(() => undefined);

    async function completeAuth() {
      const supabase = getBrowserSupabaseClient();
      const params = new URLSearchParams(window.location.search);
      const authMethod: AuthMethod = params.get("method") === "email" ? "email" : "google";
      const oauthError = params.get("error_description") ?? params.get("error");
      const code = params.get("code");
      setMethod(authMethod);

      if (oauthError) throw new Error(oauthError);

      const direct = readGoogleDirectCallback();
      if (direct.kind !== "none") {
        clearGoogleDirectState();
        if (direct.kind === "error") {
          if (direct.message !== "access_denied") disableGoogleDirectOnThisDevice();
          trackProductEvent("onboarding_auth_failed", { method: "google_direct", reason: direct.message.slice(0, 80) });
          throw new Error(direct.message);
        }
        const { error } = await supabase.auth.signInWithIdToken({ provider: "google", token: direct.idToken, nonce: direct.nonce });
        if (error) {
          disableGoogleDirectOnThisDevice();
          trackProductEvent("onboarding_auth_failed", { method: "google_direct", reason: error.message.slice(0, 80) });
          throw error;
        }
      }

      if (code) {
        const { error } = await supabase.auth.exchangeCodeForSession(code);
        if (error) throw error;
      }

      const guest = await getOrCreateLocalGuest();
      const acquisition = readAcquisitionContext();
      const claim = await claimRegistrationAfterAuth(registrationLocale, {
        anonymousId: guest.guestId,
        source: acquisition.source,
        medium: acquisition.medium,
        campaign: acquisition.campaign,
        cohortId: acquisition.cohortId,
        referralCode: guest.pendingReferral?.referralCode
      });
      await markLocalGuestClaimed(claim.userId);
      await claimReferralAfterAuth(guest.pendingReferral, guest.guestId);
      await markPendingReferralClaimed();
      trackProductEvent("onboarding_completed", { method: authMethod, version: "first_step_v4" });

      if (claim.registrationReward.claimed) {
        storePostAuthReward(claim.registrationReward);
        window.location.replace("/?view=people&auth=complete");
        return;
      }

      window.location.replace("/?view=people");
    }

    completeAuth().catch((error) => {
      console.error(error);
      setStatus("error");
    });
  }, []);

  async function retrySignIn() {
    setStatus("loading");
    try {
      trackProductEvent("onboarding_auth_started", { method: "google", retry: true, version: "first_step_v4" });
      // retry always takes the old, proven flow
      await signInWithGoogle({ legacy: true });
    } catch (error) {
      console.error(error);
      setStatus("error");
    }
  }

  return (
    <main className="auth-callback-screen">
      <section>
        <strong>{status === "loading" ? translate(locale, "auth.callback.finishing") : translate(locale, "auth.callback.error")}</strong>
        {status === "error" ? (
          <div className="auth-callback-actions">
            {method === "google" ? (
              <button className="challenge-primary-action" type="button" onClick={() => void retrySignIn()}>
                {translate(locale, "auth.callback.retry")}
              </button>
            ) : null}
            <button
              className={method === "email" ? "challenge-primary-action" : "challenge-secondary-action"}
              type="button"
              onClick={() => window.location.replace("/?auth=signin")}
            >
              {translate(locale, "auth.callback.back")}
            </button>
          </div>
        ) : null}
      </section>
    </main>
  );
}
