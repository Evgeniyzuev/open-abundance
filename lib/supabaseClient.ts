import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/database.types";
import type { PendingReferral } from "@/lib/guestIdentity";
import { detectBrowserLocale, normalizeLocale, type AppLocale } from "@/lib/i18n";
import { startGoogleDirectSignIn } from "@/lib/googleDirectSignIn";

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "https://bsikxrsguwketlloflgi.supabase.co";
const SUPABASE_ANON_KEY = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

export const POST_AUTH_REWARD_STORAGE_KEY = "openAbundancePostAuthReward";

export type AuthMethod = "google" | "email";

export type RegistrationReward = {
  coreAmount: number;
  walletAmount: number;
  coreBalanceAfter: number | null;
  walletBalanceAfter: number | null;
  claimed: boolean;
};

export type RegistrationClaimResult = {
  registrationReward: RegistrationReward;
  userId: string;
};

export type RegistrationAttribution = {
  anonymousId?: string;
  source?: string;
  medium?: string;
  campaign?: string;
  cohortId?: string;
  referralCode?: string;
};

let browserClient: SupabaseClient<Database> | undefined;

export function getBrowserSupabaseClient(): SupabaseClient<Database> {
  if (!SUPABASE_ANON_KEY) {
    throw new Error("NEXT_PUBLIC_SUPABASE_ANON_KEY is missing.");
  }

  browserClient ??= createClient<Database>(SUPABASE_URL, SUPABASE_ANON_KEY, {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: true
    }
  });

  return browserClient;
}

export async function signInWithGoogle(options: { legacy?: boolean } = {}): Promise<void> {
  // Our own domain on Google's screen when NEXT_PUBLIC_GOOGLE_CLIENT_ID is set; otherwise the old flow.
  if (!options.legacy && (await startGoogleDirectSignIn())) return;
  const supabase = getBrowserSupabaseClient();
  const { error } = await supabase.auth.signInWithOAuth({
    provider: "google",
    options: { redirectTo: getAuthCallbackUrl("google") }
  });

  if (error) throw error;
}

export async function requestEmailOtp(email: string): Promise<void> {
  const supabase = getBrowserSupabaseClient();
  const { error } = await supabase.auth.signInWithOtp({
    email: email.trim(),
    options: {
      shouldCreateUser: true
    }
  });

  if (error) throw error;
}

export async function verifyEmailOtp(email: string, token: string): Promise<void> {
  const supabase = getBrowserSupabaseClient();
  const { error } = await supabase.auth.verifyOtp({
    email: email.trim(),
    token: token.trim(),
    type: "email"
  });

  if (error) throw error;
}

function getAuthCallbackUrl(method: AuthMethod): string {
  const callbackUrl = new URL("/auth/callback", window.location.origin);
  callbackUrl.searchParams.set("method", method);
  return callbackUrl.toString();
}

export async function claimRegistrationAfterAuth(
  locale: AppLocale = detectBrowserLocale(),
  attribution: RegistrationAttribution = {}
): Promise<RegistrationClaimResult> {
  const supabase = getBrowserSupabaseClient();
  const {
    data: { session },
    error: sessionError
  } = await supabase.auth.getSession();

  if (sessionError) throw sessionError;
  if (!session?.access_token) throw new Error("Supabase session is missing.");

  const response = await fetch("/api/auth/claim", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${session.access_token}`
    },
    body: JSON.stringify({
      defaultLocale: normalizeLocale(locale),
      anonymousId: attribution.anonymousId,
      acquisitionSource: attribution.source,
      acquisitionMedium: attribution.medium,
      campaign: attribution.campaign,
      cohortId: attribution.cohortId,
      referralCode: attribution.referralCode
    })
  });

  const payload = (await response.json()) as Partial<RegistrationClaimResult> & { error?: string };
  if (!response.ok || !payload.userId || !payload.registrationReward) {
    throw new Error(payload.error ?? "Failed to claim guest identity.");
  }

  return {
    registrationReward: payload.registrationReward,
    userId: payload.userId
  };
}

export function storePostAuthReward(reward: RegistrationReward): void {
  if (typeof window === "undefined" || !reward.claimed) return;
  window.sessionStorage.setItem(POST_AUTH_REWARD_STORAGE_KEY, JSON.stringify(reward));
}

export function consumePostAuthReward(): RegistrationReward | null {
  if (typeof window === "undefined") return null;

  try {
    const raw = window.sessionStorage.getItem(POST_AUTH_REWARD_STORAGE_KEY);
    window.sessionStorage.removeItem(POST_AUTH_REWARD_STORAGE_KEY);
    if (!raw) return null;
    const value = JSON.parse(raw) as Partial<RegistrationReward>;
    if (!value.claimed) return null;
    const legacy = value as Partial<RegistrationReward> & { account?: "core" | "wallet"; amount?: number; balanceAfter?: number | null };
    const coreAmount = typeof value.coreAmount === "number" ? value.coreAmount : legacy.account === "core" ? Number(legacy.amount ?? 0) : 0;
    const walletAmount = typeof value.walletAmount === "number" ? value.walletAmount : legacy.account === "wallet" ? Number(legacy.amount ?? 0) : 0;
    return {
      coreAmount,
      walletAmount,
      coreBalanceAfter: typeof value.coreBalanceAfter === "number" ? value.coreBalanceAfter : legacy.account === "core" && typeof legacy.balanceAfter === "number" ? legacy.balanceAfter : null,
      walletBalanceAfter: typeof value.walletBalanceAfter === "number" ? value.walletBalanceAfter : legacy.account === "wallet" && typeof legacy.balanceAfter === "number" ? legacy.balanceAfter : null,
      claimed: true
    };
  } catch {
    return null;
  }
}

export async function claimReferralAfterAuth(
  pendingReferral: PendingReferral | undefined,
  guestId: string
): Promise<void> {
  const supabase = getBrowserSupabaseClient();
  const {
    data: { session },
    error: sessionError
  } = await supabase.auth.getSession();

  if (sessionError) throw sessionError;
  if (!session?.access_token) throw new Error("Supabase session is missing.");

  const response = await fetch("/api/referrals/claim", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${session.access_token}`
    },
    body: JSON.stringify({
      referralCode: pendingReferral?.referralCode,
      guestId,
      capturedAt: pendingReferral?.capturedAt
    })
  });

  const payload = (await response.json()) as { error?: string };
  if (!response.ok || payload.error) {
    throw new Error(payload.error ?? "Failed to claim referral.");
  }
}
