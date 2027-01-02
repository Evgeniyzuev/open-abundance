import Link from "next/link";
import { curvePath, growthPagePath } from "@/lib/growthPage";
import { GROWTH_LABELS, growthMoney } from "@/lib/growthPageLabels";
import type { PublicGrowthPage } from "@/lib/growthPageServer";
import GrowthShare from "./GrowthShare";
import s from "./growth.module.css";

/** The growth page itself, from data already loaded and counted by OA. */
export default function GrowthView({ page }: { page: PublicGrowthPage }) {
  const { growth, locale } = page;
  const labels = GROWTH_LABELS[locale];
  const money = (value: number) => growthMoney(value, locale);
  const updated = new Date(page.updatedAt).toLocaleDateString(locale === "ru" ? "ru-RU" : "en-US", { day: "numeric", month: "long", year: "numeric" });
  const repeat = new URLSearchParams({ utm_source: "growth", utm_medium: "growth_page", utm_campaign: page.username });
  const repeatHref = page.inviteCode ? `/i/${encodeURIComponent(page.inviteCode)}?${repeat}` : `/?${repeat}`;
  const path = curvePath(growth.curve, 300, 90);
  const maxGroup = Math.max(...growth.groups.map((group) => group.amount), 0.01);

  return (
    <main className={s.page} lang={locale}>
      <div className={s.card}>
        <header className={s.top}>
          <Link className={s.brand} href={`/?${repeat}`}>Open Abundance</Link>
          <span className={s.badge} title={labels.verifiedNote}>✓ {labels.verified}</span>
        </header>

        <section className={s.hero}>
          <div className={s.person}>
            {page.avatarUrl ? (
              // eslint-disable-next-line @next/next/no-img-element -- avatars come from several hosts; a plain img keeps the page free of image config.
              <img className={s.avatar} src={page.avatarUrl} alt="" width={64} height={64} />
            ) : (
              <span className={s.avatarEmpty} aria-hidden="true">{page.displayName.slice(0, 1).toUpperCase()}</span>
            )}
            <div>
              <strong className={s.name}>{page.displayName}</strong>
              <small className={s.handle}>@{page.username} · {labels.days(growth.days)}</small>
            </div>
          </div>
          <p className={s.eyebrow}>{labels.eyebrow}</p>
          <div className={s.big}>
            <span className={s.bigLabel}>{labels.coreNow}</span>
            <strong className={s.bigValue}>{money(growth.balance)}</strong>
            <span className={s.bigFrom}>
              {labels.from(money(growth.start))}
              {growth.multiple ? <b className={s.multiple}> ×{growth.multiple.toLocaleString(locale === "ru" ? "ru-RU" : "en-US")}</b> : null}
            </span>
          </div>
          {path ? (
            <svg className={s.curve} viewBox="0 0 300 100" preserveAspectRatio="none" role="img" aria-label={`${labels.curve}: ${money(growth.start)} → ${money(growth.balance)}`}>
              <defs>
                <linearGradient id="growthFill" x1="0" x2="0" y1="0" y2="1">
                  <stop offset="0%" stopColor="#7ee2a8" stopOpacity="0.45" />
                  <stop offset="100%" stopColor="#7ee2a8" stopOpacity="0" />
                </linearGradient>
              </defs>
              <path d={`${path} L300 100 L0 100 Z`} fill="url(#growthFill)" transform="translate(0 5)" />
              <path d={path} fill="none" stroke="#7ee2a8" strokeWidth="2.5" vectorEffect="non-scaling-stroke" strokeLinejoin="round" transform="translate(0 5)" />
            </svg>
          ) : null}
        </section>

        <section className={s.stats} aria-label={labels.split}>
          <div><strong>{page.level}</strong><small>{labels.level}</small></div>
          <div><strong>{page.tasksDone}</strong><small>{labels.tasks}</small></div>
          <div><strong>{page.wishesDone}</strong><small>{labels.wishes}</small></div>
        </section>

        <section className={s.split}>
          <h2>{labels.split}</h2>
          <p className={s.earned}>{labels.earned}: <strong>{money(growth.earned)}</strong></p>
          <ul>
            {growth.groups.map((group) => (
              <li key={group.key} className={group.key === "invites" ? s.invites : undefined}>
                <span className={s.groupName}>{labels.groups[group.key]}</span>
                <span className={s.groupValue}>{money(group.amount)}</span>
                <span className={s.bar} aria-hidden="true"><span className={s[`tone_${group.key}`]} style={{ width: `${Math.max((group.amount / maxGroup) * 100, group.amount > 0 ? 3 : 0)}%` }} /></span>
              </li>
            ))}
          </ul>
          <small>{labels.splitNote}</small>
        </section>

        {page.publicWishes.length ? (
          <section className={s.wishes}>
            <h2>{labels.wishList}</h2>
            <ul>{page.publicWishes.map((title, index) => <li key={`${index}-${title}`}>✓ {title}</li>)}</ul>
          </section>
        ) : null}

        <Link className={s.cta} href={repeatHref}>{labels.cta}</Link>
        <p className={s.ctaNote}>{labels.ctaNote}</p>

        <GrowthShare
          path={growthPagePath(page.username)}
          storyImage={`/api/og/growth/${encodeURIComponent(page.username)}?format=story`}
          text={labels.shareText(page.displayName)}
          labels={{ share: labels.share, copied: labels.copied, story: labels.story }}
        />

        <footer className={s.foot}>
          <small>{labels.verifiedNote} {labels.updated(updated)}</small>
        </footer>
      </div>
    </main>
  );
}
