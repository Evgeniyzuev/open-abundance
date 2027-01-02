import type { Metadata } from "next";
import Link from "next/link";
import { createServiceSupabaseClient } from "@/lib/serverSupabase";
import { settlementFunnel, type SettlementFunnel } from "@/lib/settlementFunnel";
import { buildTreasuryCoverageReport, type CoverageLight, type TreasuryCoverageReport } from "@/lib/treasuryCoverage";
import { loadTonDepositConfig } from "@/lib/tonDeposits";

// Public proof of reserves (docs/SETTLEMENT_LAYER_AND_RESILIENCE.md 1.3, FAIR_ECONOMY_DECISIONS.md 2.12).
// Built at most once an hour: the on-chain balance calls are not repeated for every visitor.
export const revalidate = 3600;

export const metadata: Metadata = {
  title: "Reserve: what backs Open Abundance Wallet",
  description: "Public reserve page: Wallet obligations of all participants against the on-chain reserve, the coverage light and how much is settled inside the community.",
  alternates: { canonical: "/reserve" }
};

const CTA = "/?utm_source=reserve&utm_medium=public_reserve";
const LIGHT: Record<CoverageLight, { mark: string; ru: string; en: string; meaning: string }> = {
  green: { mark: "🟢", ru: "зелёный", en: "green", meaning: "резерв покрывает обычные выводы с большим запасом" },
  yellow: { mark: "🟡", ru: "жёлтый", en: "yellow", meaning: "резерва хватает на обычные выводы, но запас меньше" },
  red: { mark: "🔴", ru: "красный", en: "red", meaning: "запас мал: команда пополняет резерв и осторожнее выдаёт новые награды в Кошелёк" },
  black: { mark: "⚫", ru: "чёрный", en: "black", meaning: "резерва очень мало: крупные выводы могут идти дольше, пока резерв пополняется" },
  unknown: { mark: "⚪", ru: "нет данных", en: "unknown", meaning: "не удалось прочитать баланс резерва в сети; страница обновится в течение часа" }
};

type ReserveData = {
  report: TreasuryCoverageReport | null;
  reserveAddress: string | null;
  multisigAddress: string | null;
  funnel: SettlementFunnel | null;
};

async function loadReserve(): Promise<ReserveData> {
  const multisigAddress = process.env.RESERVE_MULTISIG_ADDRESS?.trim() || null;
  try {
    const db = createServiceSupabaseClient();
    const [report, config, ledger] = await Promise.all([
      buildTreasuryCoverageReport(db as never).catch(() => null),
      loadTonDepositConfig(db as never).catch(() => null),
      (db as unknown as { from: (table: string) => any }).from("wallet_ledger")
        .select("operation_type,direction,amount")
        .gte("created_at", new Date(Date.now() - 30 * 86_400_000).toISOString())
        .limit(20_000)
        .then((result: { data: unknown[] | null; error: unknown }) => (result.error ? null : result.data))
    ]);
    return {
      report,
      reserveAddress: config?.deposit_address ?? null,
      multisigAddress,
      funnel: ledger ? settlementFunnel(ledger as never) : null
    };
  } catch {
    return { report: null, reserveAddress: null, multisigAddress, funnel: null };
  }
}

export default async function ReservePage() {
  const { report, reserveAddress, multisigAddress, funnel } = await loadReserve();
  const light = LIGHT[report?.light ?? "unknown"];
  const explorer = (address: string) => `https://tonviewer.com/${address}`;

  return (
    <main className="legal-page">
      <article className="legal-document">
        <header className="legal-document-header">
          <Link className="legal-home-link" href={CTA}>Open Abundance</Link>
        </header>

        <div className="legal-document-title">
          <h1>Резерв · Reserve</h1>
          <p>Здесь каждый может проверить, чем обеспечены остатки Кошелька (Wallet) всех участников: сколько система должна людям и сколько лежит в резерве в сети TON. Anyone can check what backs participants&apos; Wallet balances: total obligations against the on-chain reserve.</p>
        </div>

        <div className="legal-sections">
          <section>
            <h2>{light.mark} Светофор: {light.ru} · {light.en}</h2>
            <p>{light.meaning}.</p>
            {report?.coverageRatio !== null && report?.coverageRatio !== undefined ? (
              <p>Покрытие: <strong>{percent(report.coverageRatio)}</strong> обязательств Кошелька. Если TON подешевеет на 30%: {report.stressCoverageRatio === null ? "—" : percent(report.stressCoverageRatio)}.</p>
            ) : null}
            <p>Полного покрытия не требуется: одновременно выводят лишь малую часть Кошелька. Пороги: зелёный от {percent(report?.thresholds.green ?? 0.6)}, жёлтый от {percent(report?.thresholds.yellow ?? 0.3)}, красный от {percent(report?.thresholds.red ?? 0.1)}.</p>
          </section>

          <section>
            <h2>Обязательства · Obligations</h2>
            {report ? (
              <p>Остатки Кошелька: <strong>{money(report.liabilities.walletBalanceTotal)}</strong> на {report.liabilities.walletAccounts} счетах. Выводы в пути: {money(report.liabilities.withdrawalsInFlight)}. На ручной проверке: {money(report.liabilities.manualReviewTotal)}. Всего: <strong>{money(report.liabilities.total)}</strong>.</p>
            ) : <p>Данные временно недоступны. Temporarily unavailable.</p>}
            <p>Ядро (Core) в обязательства не входит: Ядро не выводится, выводится только часть его дохода, когда она попала в Кошелёк.</p>
          </section>

          <section>
            <h2>Резерв · Reserve</h2>
            {report ? (
              <p>TON: {report.treasury.tonBalance === null ? "—" : report.treasury.tonBalance.toFixed(2)} ({report.treasury.tonUsd === null ? "—" : money(report.treasury.tonUsd)}). USDT: {report.treasury.usdtBalance === null ? "—" : report.treasury.usdtBalance.toFixed(2)}. Всего: <strong>{report.treasury.totalUsd === null ? "—" : money(report.treasury.totalUsd)}</strong>.</p>
            ) : null}
            {reserveAddress ? <p>Адрес резерва для пополнений и выводов: <a href={explorer(reserveAddress)} rel="noopener noreferrer" target="_blank"><code>{reserveAddress}</code></a>. Баланс и все переводы видны в обозревателе сети.</p> : null}
            {multisigAddress ? (
              <p>Основной резерв на мультиподписи (перевод требует подписей нескольких хранителей ключей): <a href={explorer(multisigAddress)} rel="noopener noreferrer" target="_blank"><code>{multisigAddress}</code></a>. Его баланс пока смотрите по ссылке, в цифры выше он ещё не входит.</p>
            ) : (
              <p>Следующий шаг: основной резерв переходит на кошелёк с мультиподписью, а на адресе выше остаётся только суточная сумма для выводов.</p>
            )}
            {report ? <p>За всё время зачислено пополнений: {money(report.flows.depositsCreditedTotal)}, выплачено выводов: {money(report.flows.withdrawalsPaidTotal)}.</p> : null}
          </section>

          <section>
            <h2>Расчёты внутри сообщества · Settled inside (30 дней)</h2>
            {funnel ? (
              <>
                <p>Внутри OA (Маркет, переводы, покупки): <strong>{money(funnel.internal)}</strong>, из них в рассрочку под Ядро: {money(funnel.installment)}. Между людьми через P2P: {money(funnel.p2p)}.</p>
                <p>Через резерв: пополнения {money(funnel.externalIn)}, выводы {money(funnel.externalOut)}. {funnel.reservePer100 === null ? "" : `На каждые $100 внутри через резерв прошло $${funnel.reservePer100.toFixed(0)}.`}</p>
              </>
            ) : <p>Данные временно недоступны.</p>}
            <p>Чем больше сделок закрывается внутри, тем меньше нужен внешний резерв. Цель: меньше $20 через резерв на каждые $100 внутри.</p>
          </section>

          <section>
            <h2>Как проверить самому · Verify it yourself</h2>
            <p>1. Откройте адрес резерва в обозревателе и сравните баланс. 2. Свой остаток Кошелька и все операции видны в приложении в разделе «Кошелёк». 3. Следующим шагом публикуем раз в сутки хеш всех остатков в сеть TON, чтобы каждый мог убедиться, что его остаток учтён и прошлые записи не переписаны.</p>
            <p>Обновлено: {report ? new Date(report.generatedAt).toISOString().slice(0, 16).replace("T", " ") : "—"} UTC. Страница пересчитывается раз в час.</p>
          </section>
        </div>

        <Link className="legal-primary-action" href={CTA}>Открыть Open Abundance · Open the app</Link>
      </article>
    </main>
  );
}

function money(value: number): string {
  return `$${value.toLocaleString("en-US", { maximumFractionDigits: 2, minimumFractionDigits: 2 })}`;
}

function percent(value: number): string {
  return `${Math.round(value * 100)}%`;
}
