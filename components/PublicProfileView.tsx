import { socialHandle } from "@/lib/personName";
import type { ReactNode } from "react";
import type { PublicProfilePayload as ProfileData } from "./social/socialTypes";
import { ProfilePortrait, MentorPortrait } from "./ProfilePortrait";
import { MentorGrowth } from "./ProfileGrowth";
import { MENTORS } from "@/lib/mentors";
import { ExternalLink } from "lucide-react";
import RealityView from "@/components/RealityView";
import type { AppLocale, MessageKey } from "@/lib/i18n";
import { formatAdaptiveMoney } from "@/lib/moneyFormat";
import SafeImage from "@/components/ui/SafeImage";

export type PublicProfilePayload = ProfileData;

export function PublicPortrait({
  payload,
  name,
  locale,
  t,
}: {
  payload: PublicProfilePayload;
  name: string;
  locale: AppLocale;
  t: (key: MessageKey, values?: Record<string, string | number>) => string;
}) {
  if (payload.mentorEpisodes)
    return (
      <MentorPortrait mentor={MENTORS[payload.mentorKey ?? "alina"]} level={payload.mentorCore?.level} ru={locale === "ru"} />
    );
  const profile = payload.profile;
  return (
    <ProfilePortrait
      name={name}
      subtitle={socialHandle(profile) === name ? undefined : socialHandle(profile)}
      level={profile.level}
      label={t("profile.levelBadge", { level: profile.level })}
      photo={profile.avatar_url}
      position={profile.avatar_position ?? "50% 50%"}
    />
  );
}

export function PublicProfileView({
  wishes,
  payload,
  locale,
  t,
}: {
  wishes?: ReactNode;
  payload: PublicProfilePayload;
  locale: AppLocale;
  t: (key: MessageKey, values?: Record<string, string | number>) => string;
}) {
  return (
    <section className="public-user-content">
      {payload.mentorEpisodes ? (
        <MentorGrowth ru={locale === "ru"} core={payload.mentorCore} />
      ) : null}
      {payload.mentorEpisodes?.length ? (
        <a className="oa-latest" href={`/d/${payload.mentorEpisodes[0].id}`}>
          {payload.mentorEpisodes[0].cover ? <img alt="" src={payload.mentorEpisodes[0].cover} /> : null}
          <div>
            <small>
              {t("reality.title")} · {payload.mentorEpisodes[0].day}
            </small>
            <strong>{payload.mentorEpisodes[0].title}</strong>
          </div>
        </a>
      ) : null}
      {payload.mentorEpisodes ? (
        <a className="legal-primary-action" href={MENTORS[payload.mentorKey ?? "alina"].path}>
          {locale === "ru" ? "Все истории" : "All stories"}
        </a>
      ) : null}
      {payload.profile.bio ? <p className="public-user-bio">{payload.profile.bio}</p> : null}
      {!payload.mentorEpisodes && <RealityView userId={payload.profile.user_id} locale={locale} t={t} isOwner={payload.relation.isSelf} />}
      {payload.links.length ? (
        <div className="profile-links">
          {payload.links.map((link) => (
            <a href={link.url} target="_blank" rel="noreferrer" key={link.id}>
              <ExternalLink size={15} />
              {link.label ?? readableHost(link.url)}
            </a>
          ))}
        </div>
      ) : null}
      {!payload.mentorEpisodes && payload.economyMetrics?.length ? (
        <details className="oa-profile-more">
          <summary>{t("wallet.economy.title")}</summary>
          <section className="economy-metrics-panel public-economy-panel">
            <div className="economy-metrics-header">
              <div>
                <p>{t("wallet.economy.explainer")}</p>
              </div>
            </div>
            {payload.economyMetrics.map((metric) => {
              const periodType = String(metric.periodType ?? "lifetime") as "day" | "month" | "year" | "lifetime";
              const periodKey = String(metric.periodKey ?? "lifetime");
              const labels: Record<string, MessageKey> = {
                wallet_inflows_total: "wallet.economy.inflows",
                wallet_outflows_total: "wallet.economy.outflows",
                marketplace_sales_gross: "wallet.economy.marketplaceSales",
                marketplace_purchases_gross: "wallet.economy.marketplacePurchases",
                marketplace_completed_sales_count: "wallet.economy.marketplaceSales",
                marketplace_completed_purchase_count: "wallet.economy.marketplacePurchases",
                core_growth_total: "wallet.economy.coreGrowth",
                core_level_end: "wallet.core",
              };
              return (
                <div key={`${periodType}:${periodKey}`}>
                  <small>
                    {t(`wallet.economy.period.${periodType}` as MessageKey)} · {periodKey}
                  </small>
                  <div className="economy-metrics-grid">
                    {Object.entries(metric)
                      .filter(([key]) => key !== "periodType" && key !== "periodKey" && labels[key])
                      .map(([key, value]) => (
                        <div className="economy-metric-card" key={key}>
                          <span>{t(labels[key])}</span>
                          <strong>
                            {key === "core_level_end" ? String(value) : formatAdaptiveMoney(Number(value), locale)}
                          </strong>
                        </div>
                      ))}
                  </div>
                </div>
              );
            })}
          </section>
        </details>
      ) : null}
      {payload.publicWishes.length ? (
        <details className="oa-profile-more">
          <summary>
            {t("wishes.publicTitle")} · {payload.publicWishes.length}
          </summary>
          {wishes ?? (
            <section className="public-wishes-panel">
              <div className="public-wish-list">
                {payload.publicWishes.map((wish) => (
                  <article className="public-wish-card" key={wish.id}>
                    {wish.image_url ? (
                      <SafeImage
                        fallback={<span className="public-wish-placeholder">{wish.title.slice(0, 1)}</span>}
                        src={wish.image_url}
                      />
                    ) : (
                      <span className="public-wish-placeholder">{wish.title.slice(0, 1)}</span>
                    )}
                    <div>
                      <strong>{wish.title}</strong>
                      {wish.description ? <p>{wish.description}</p> : null}
                      <div className="public-wish-meta">
                        <span>{t("wishes.level", { level: wish.difficulty_level })}</span>
                        <span>{t("wishes.copiedCount", { count: wish.copied_count })}</span>
                      </div>
                    </div>
                  </article>
                ))}
              </div>
            </section>
          )}
        </details>
      ) : null}
    </section>
  );
}

function readableHost(value: string): string {
  try {
    return new URL(value).hostname.replace(/^www\./, "");
  } catch {
    return value;
  }
}
