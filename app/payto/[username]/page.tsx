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
  ru: {
    kicker: "Перевод через Open Abundance",
    level: (level: number) => `Уровень ${level}`,
    amount: "Сумма, $",
    note: "Сообщение (необязательно)",
    notePlaceholder: "Спасибо за стрим!",
    submit: "Перевести без комиссии",
    howTitle: "Как это работает",
    steps: [
      "Вход за минуту: Google или почта, а в Telegram-приложении OA сразу.",
      "Если на Wallet не хватает, пополните любым доступным способом: криптой (USDT, TON), через CryptoBot или у другого участника (P2P). После пополнения перевод откроется сам.",
      "Перевод внутри Open Abundance идёт без комиссии, получатель сразу видит его и ваше сообщение."
    ],
    about: "Что такое Open Abundance"
  },
  en: {
    kicker: "Transfer via Open Abundance",
    level: (level: number) => `Level ${level}`,
    amount: "Amount, $",
    note: "Message (optional)",
    notePlaceholder: "Thanks for the stream!",
    submit: "Send with no fee",
    howTitle: "How it works",
    steps: [
      "Sign in within a minute: Google or email; inside the OA Telegram app you are already in.",
      "If your Wallet is short, top it up any available way: crypto (USDT, TON), CryptoBot or another member (P2P). The transfer reopens after the top-up.",
      "Transfers inside Open Abundance have no fee; the recipient sees the payment and your message right away."
    ],
    about: "What is Open Abundance"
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
    <main className="legal-page">
      <article className="legal-document" lang={locale} style={{ maxWidth: 520 }}>
        <header className="legal-document-header">
          <Link className="legal-home-link" href="/?utm_source=payto&utm_medium=pay_page">Open Abundance</Link>
        </header>

        <div className="legal-document-title" style={{ justifyItems: "center", textAlign: "center" }}>
          <small>{labels.kicker}</small>
          {payee.avatar_url ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={payee.avatar_url} alt="" width={88} height={88} style={{ borderRadius: "50%", objectFit: "cover" }} />
          ) : null}
          <h1 style={{ fontSize: "clamp(1.8rem, 6vw, 2.4rem)" }}>{name}</h1>
          <p>@{payee.username}{payee.level ? ` · ${labels.level(payee.level)}` : ""}</p>
        </div>

        <form action="/" method="get" style={{ display: "grid", gap: 14, minWidth: 0 }}>
          <input type="hidden" name="view" value="wallet.wallet" />
          <input type="hidden" name="payto" value={payee.username} />
          <input type="hidden" name="utm_source" value="payto" />
          <div style={{ display: "flex", flexWrap: "wrap", gap: 8, justifyContent: "center" }}>
            {PRESETS.map((value) => (
              <Link
                key={value}
                href={presetHref(value)}
                className={value === amount ? "challenge-primary-action" : "secondary-button"}
                style={{ minWidth: 56, textAlign: "center", textDecoration: "none" }}
              >
                ${value}
              </Link>
            ))}
          </div>
          <label className="topup-field">
            <span>{labels.amount}</span>
            <input name="amount" type="text" inputMode="decimal" defaultValue={amount} placeholder="5" pattern="\d{1,6}([.,]\d{1,2})?" style={INPUT_STYLE} />
          </label>
          <label className="topup-field">
            <span>{labels.note}</span>
            <input name="note" type="text" maxLength={PAY_TO_NOTE_MAX} defaultValue={note} placeholder={labels.notePlaceholder} style={INPUT_STYLE} />
          </label>
          <button className="challenge-primary-action" type="submit">{labels.submit}</button>
        </form>

        <section>
          <h2 style={{ fontSize: "1.05rem", margin: "0 0 8px" }}>{labels.howTitle}</h2>
          <ol style={{ margin: 0, paddingLeft: 20, display: "grid", gap: 6, color: "var(--muted)" }}>
            {labels.steps.map((step) => <li key={step}>{step}</li>)}
          </ol>
        </section>

        <footer style={{ display: "flex", justifyContent: "space-between", gap: 12, color: "var(--muted)", fontSize: "0.85rem" }}>
          <Link href="/why" style={{ color: "inherit" }}>{labels.about}</Link>
        </footer>
      </article>
    </main>
  );
}
