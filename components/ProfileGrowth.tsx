import { ChevronDown } from "lucide-react";
import { installmentLimit } from "@/lib/coreInstallments";
import { coreForLevel } from "@/lib/wishPrice";
import type { MentorCore } from "@/lib/mentorCoreServer";

export function GrowthLine({ values }: { values: number[] }) {
  if (values.length < 2) return null;
  const min = Math.min(...values);
  const spread = Math.max(...values) - min;
  const y = (v: number) => (spread ? 39 - ((v - min) * 34) / spread : 22);
  return (
    <svg className="oa-growth-line" aria-hidden="true" viewBox="0 0 124 44">
      <path d="M3 39H121 M3 22H121 M3 5H121" stroke="currentColor" opacity=".14" />
      <polyline
        stroke="currentColor"
        fill="none"
        strokeWidth="2.6"
        strokeLinejoin="round"
        strokeLinecap="round"
        points={values.map((v, i) => [3 + (118 * i) / (values.length - 1), y(v)].join(",")).join(" ")}
      />
      <circle cx="121" cy={y(values[values.length - 1])} r="3" fill="currentColor" />
    </svg>
  );
}

export function MentorGrowth({ core, ru = true }: { core?: MentorCore; ru?: boolean }) {
  if (!core) return null;
  const values = core.history.map(point => point.balance);
  if (values.at(-1) !== core.balance) values.push(core.balance);
  const gain = core.balance - values[0];
  const advance = installmentLimit({ core: core.balance, completedDeals: 0, open: 0, humanityConfirmed: true });
  const remaining = coreForLevel(core.level + 1) - core.balance;
  const amount = (v: number) => v.toLocaleString(ru ? "ru-RU" : "en-US", { minimumFractionDigits: 2, maximumFractionDigits: 6 }) + " $";
  const plannedAmount = (v: number) => v.toLocaleString(ru ? "ru-RU" : "en-US", { maximumFractionDigits: 2 }) + " $";
  return (
    <details className="oa-growth oa-fiction">
      <summary>
        <span>
          <small>{ru ? "Ядро · Демо" : "Core · Demo"}</small>
          <strong>{amount(core.balance)}</strong>
          {gain > 0 && <small>+{amount(gain)} {ru ? "за период" : "this period"}</small>}
        </span>
        <GrowthLine values={values} />
        <ChevronDown size={18} />
      </summary>
      <section className="oa-demo-breakdown">
        <p>{ru ? "План на 30 дней — добавить 300 $ без учёта процентов. Суммы в реалити смоделированы и недоступны для вывода." : "The 30-day plan is to add $300 before interest. Story balances are simulated and cannot be withdrawn."}</p>
        {core.days > 0 && <>
          <div><span>{ru ? "Закрыто дней" : "Days completed"}</span><b>{core.days}</b></div>
          <div><span>{ru ? "План за эти дни" : "Scheduled so far"}</span><b>{plannedAmount(core.target)}</b></div>
          <div><span>{ru ? "Добавлено без процентов" : "Added before interest"}</span><b>{plannedAmount(core.actual + core.paid)}</b></div>
        </>}
        {core.pending ? <p>{ru ? "Ждём данные начислений" : "Waiting for accrual data"}</p> :
          <div><span>{ru ? "Следующий день по плану" : "Next scheduled day"}</span><b>{core.next ? plannedAmount(core.next) : (ru ? "Пауза" : "Rest day")}</b></div>}
        {remaining > 0 && <div><span>{ru ? "До уровня" : "To level"} {core.level + 1}</span><b>{amount(remaining)}</b></div>}
        <p>{ru ? `Аванс от Ядра · Пример для новичка без долгов при таком ядре — до ${amount(advance)} в рассрочку. Фактический лимит проверяется в Кошельке.` : `Core Advance · A debt-free newcomer with this Core could qualify for up to ${amount(advance)} in installments. Check Wallet for your actual limit.`}</p>
      </section>
      <div className="oa-ledger">
        <div><span>{ru ? "Сейчас" : "Now"}</span><b>{amount(core.balance)}</b></div>
        {core.history.map(({ date, balance }, index) => (
          <div key={date}>
            <span>{date} UTC{index > 0 && balance > core.history[index - 1].balance && <small>+{amount(balance - core.history[index - 1].balance)}</small>}</span>
            <b>{amount(balance)}</b>
          </div>
        )).reverse()}
      </div>
    </details>
  );
}
