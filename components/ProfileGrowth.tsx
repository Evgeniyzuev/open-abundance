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
  return (
    <details className="oa-growth oa-fiction">
      <summary>
        <span>
          <small>{ru ? "Ядро · Демо-модель" : "Core · Simulation"}</small>
          <strong>{amount(core.balance)}</strong>
          {gain > 0 && <small>+{amount(gain)} {ru ? "за период" : "this period"}</small>}
        </span>
        <GrowthLine values={values} />
        <ChevronDown size={18} />
      </summary>
      <section className="oa-demo-breakdown">
        <p>{ru ? "Цель на 30 дней — добавить 300 $ сверх процентов. Разницу с планом дополняет модель. Эти средства нельзя потратить или вывести." : "The 30-day goal is $300 before interest. Simulated funds cover the gap and cannot be spent or withdrawn."}</p>
        <div><span>{ru ? "Core аккаунта" : "Account Core"} · ▲{core.accountLevel}</span><b>{amount(core.account)}</b></div>
        <div><span>{ru ? "Демо-пополнения" : "Simulated additions"}</span><b>+{amount(core.paid)}</b></div>
        <div><span>{ru ? "Проценты на них" : "Simulated interest"}</span><b>+{amount(core.interest)}</b></div>
        {core.pending ? <p>{ru ? "Ждём данные начислений" : "Waiting for accrual data"}</p> :
          <p>{core.days ? (ru ? "Дней в эксперименте" : "Days completed") + " · " + core.days : (ru ? "Старт 19 декабря 2026" : "Starts December 19, 2026")} · {ru ? "Следующая цель" : "Next target"} {amount(core.next)}</p>}
        {remaining > 0 && <div><span>{ru ? "До уровня" : "To level"} {core.level + 1}</span><b>{amount(remaining)}</b></div>}
        <p>{ru ? `Аванс от Core · Пример для новичка без долгов при таком ядре — до ${amount(advance)} в рассрочку. Фактический лимит проверяется в Wallet.` : `Core Advance · A debt-free newcomer with this Core could qualify for up to ${amount(advance)} in installments. Check Wallet for your actual limit.`}</p>
      </section>
      <div className="oa-ledger">
        <div><span>{ru ? "Сейчас" : "Now"}</span><b>{amount(core.balance)}</b></div>
        {core.history.slice().reverse().map(({ date, balance, grant }) => (
          <div key={date}>
            <span>{date} UTC{grant > 0 && <small>{ru ? "Демо" : "Demo"} +{amount(grant)}</small>}</span>
            <b>{amount(balance)}</b>
          </div>
        ))}
      </div>
    </details>
  );
}
