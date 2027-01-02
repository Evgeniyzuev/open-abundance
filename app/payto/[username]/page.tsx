import type { Metadata } from "next";
import Link from "next/link";
import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { cleanPayToAmount, cleanPayToNickname, cleanPayToNote, PAY_TO_NOTE_MAX } from "@/lib/payToLink";
import { personName } from "@/lib/personName";
import { createServiceSupabaseClient } from "@/lib/serverSupabase";

export const dynamic = "force-dynamic";

type Payee = { user_id: string; username: string; display_name: string | null; avatar_url: string | null; level: number };

const PRESETS = ["1", "3", "5", "10", "25"];
// Inputs keep to the card width on narrow phones (their default size is wider than a 320 px screen).
const INPUT_STYLE = { width: "100%", minWidth: 0, boxSizing: "border-box" } as const;

const LABELS = {
  en: {
    amount: "Amount",
    notePlaceholder: "Add a message",
    submit: "Send",
    noFee: "No fee inside Open Abundance",
    howTitle: "How it works",
    steps: [
      "Sign in with Google or email. In the Telegram app you are already in.",
      "Short on Wallet? Top up with crypto, CryptoBot or another member. Then the transfer opens again.",
      "The recipient sees the money and your message right away."
    ]
  },
  ru: {
    amount: "Сумма",
    notePlaceholder: "Добавить сообщение",
    submit: "Перевести",
    noFee: "Без комиссии внутри Open Abundance",
    howTitle: "Как это работает",
    steps: [
      "Войдите через Google или почту. В Telegram-приложении вход уже выполнен.",
      "Не хватает в Кошельке? Пополните криптой, через CryptoBot или у участника. Потом перевод откроется снова.",
      "Получатель сразу увидит деньги и ваше сообщение."
    ]
  }
} as const;

async function loadPayee(raw: string): Promise<Payee | null> {
  const nickname = cleanPayToNickname(decodeURIComponent(raw));
  if (!nickname) return null;
  const db = createServiceSupabaseClient() as any;
  const select = "user_id,username,display_name,avatar_url,level";
  const { data } = await db.from("user_profiles").select(select).eq("username", nickname).is("deleted_at", null).maybeSingle();
  if (data) return data as Payee;
  // A nickname released in the last 30 days still leads to its owner, so printed QR codes keep working.
  const since = new Date(Date.now() - 30 * 24 * 60 * 60_000).toISOString();
  const { data: previous } = await db
    .from("username_changes")
    .select("user_id")
    .eq("old_username", nickname)
    .gt("changed_at", since)
    .order("changed_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (!previous?.user_id) return null;
  const { data: current } = await db.from("user_profiles").select(select).eq("user_id", previous.user_id).is("deleted_at", null).maybeSingle();
  return current?.username ? (current as Payee) : null;
}

function pageLocale(): keyof typeof LABELS {
  const accept = headers().get("accept-language") ?? "";
  // English is the base language; Russian for Russian-speaking browsers (the first users are likely here).
  return /^(ru|uk|be|kk)\b/i.test(accept.trim()) ? "ru" : "en";
}

export async function generateMetadata({ params }: { params: { username: string } }): Promise<Metadata> {
  const payee = await loadPayee(params.username);
  if (!payee) return { title: "Open Abundance", robots: { index: false, follow: false } };
  const name = personName(payee, payee.username);
  return {
    title: `${name}: перевод / transfer`,
    description: "Fee-free transfer via Open Abundance.",
    robots: { index: false, follow: true },
    openGraph: { title: `${name} \u2014 Open Abundance`, description: "Fee-free transfer via Open Abundance.", images: [{ url: `/api/og/profile/${payee.user_id}`, width: 1200, height: 630 }] }
  };
}

/**
 * /pay/@nickname (rewritten here): a person's permanent payment page. A streamer puts it on their page, a
 * shop prints its QR. The form opens the app's transfer with the person, amount and message filled in;
 * lib/payToLink.ts keeps that intent through sign-in and top-up.
 */
export default async function PayToPage({ params, searchParams }: { params: { username: string }; searchParams: Record<string, string | string[] | undefined> }) {
  const payee = await loadPayee(params.username);
  if (!payee) notFound();
  const locale = pageLocale();
  const labels = LABELS[locale];
  const name = personName(payee, payee.username);
  const first = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value);
  const amount = cleanPayToAmount(first(searchParams.amount)) ?? "";
  const note = cleanPayToNote(first(searchParams.note)) ?? "";
  const presetHref = (value: string) => {
    const query = new URLSearchParams({ amount: value });
    if (note) query.set("note", note);
    return `/pay/@${payee.username}?${query.toString()}`;
  };

  return (
    <main className="legal-page pay-page" style={{ display: "grid", placeItems: "center" }}>
      <article className="legal-document" lang={locale} style={{ maxWidth: 420, gap: 18, justifyItems: "center", textAlign: "center" }}>
        {/* The initial shows under the photo, so a slow or missing picture never leaves an empty circle. */}
        <span
          aria-hidden="true"
          style={{
            display: "grid", placeItems: "center", width: 72, height: 72, borderRadius: "50%",
            background: "var(--accent, #0a6cff)", color: "#fff", fontSize: 32, fontWeight: 800,
            backgroundImage: payee.avatar_url ? `url("${payee.avatar_url.replace(/["\\]/g, "")}")` : undefined,
            backgroundSize: "cover", backgroundPosition: "center"
          }}
        >
          {payee.avatar_url ? "" : name.slice(0, 1).toUpperCase()}
        </span>
        <div style={{ display: "grid", gap: 2 }}>
          <h1 style={{ margin: 0, fontSize: "1.6rem", lineHeight: 1.15 }}>{name}</h1>
          <span style={{ color: "var(--muted)" }}>@{payee.username}</span>
        </div>

        <form action="/" method="get" style={{ display: "grid", gap: 14, width: "100%", minWidth: 0 }}>
          <input type="hidden" name="view" value="wallet.wallet" />
          <input type="hidden" name="payto" value={payee.username} />
          <input type="hidden" name="utm_source" value="payto" />
          <label style={{ display: "flex", alignItems: "baseline", justifyContent: "center", gap: 4, fontSize: 48, fontWeight: 800 }}>
            <span aria-hidden="true">$</span>
            <input
              name="amount"
              aria-label={labels.amount}
              type="text"
              inputMode="decimal"
              defaultValue={amount}
              placeholder="0"
              pattern="\d{1,6}([.,]\d{1,2})?"
              style={{ width: `${Math.max(2, amount.length) + 1}ch`, maxWidth: "7ch", border: 0, outline: 0, background: "transparent", color: "inherit", font: "inherit", textAlign: "left" }}
            />
          </label>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 8, justifyContent: "center" }}>
            {PRESETS.map((value) => (
              <Link
                key={value}
                href={presetHref(value)}
                className={value === amount ? "challenge-primary-action" : "secondary-button"}
                style={{ minWidth: 52, padding: "8px 12px", textAlign: "center", textDecoration: "none" }}
              >
                ${value}
              </Link>
            ))}
          </div>
          <div className="topup-field">
            <input
              name="note"
              aria-label={labels.notePlaceholder}
              type="text"
              maxLength={PAY_TO_NOTE_MAX}
              defaultValue={note}
              placeholder={labels.notePlaceholder}
              style={{ ...INPUT_STYLE, fontSize: 17, fontWeight: 600 }}
            />
          </div>
          <button className="challenge-primary-action" type="submit" style={{ minHeight: 52, fontSize: 18 }}>{labels.submit}</button>
          <small style={{ color: "var(--muted)" }}>{labels.noFee}</small>
        </form>

        <details style={{ width: "100%", textAlign: "left", color: "var(--muted)" }}>
          <summary style={{ cursor: "pointer", fontWeight: 700 }}>{labels.howTitle}</summary>
          <ol style={{ margin: "8px 0 0", paddingLeft: 20, display: "grid", gap: 6 }}>
            {labels.steps.map((step) => <li key={step}>{step}</li>)}
          </ol>
        </details>

        <Link href="/why" style={{ color: "var(--muted)", fontSize: "0.8rem", fontWeight: 800, textDecoration: "none" }}>Open Abundance</Link>
      </article>
    </main>
  );
}
