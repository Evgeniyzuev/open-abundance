import { ChevronDown } from "lucide-react";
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
  const amount = (v: number) => v.toLocaleString(ru ? "ru-RU" : "en-US", { minimumFractionDigits: 2, maximumFractionDigits: 6 }) + " $";
  return (
    <details className="oa-growth oa-fiction">
      <summary>
        <span>
          <small>{ru ? "Ядро · Демо-аккаунт" : "Core · Demo account"}</small>
          <strong>{amount(core.balance)}</strong>
          {gain > 0 && <small>+{amount(gain)} {ru ? "за период" : "this period"}</small>}
        </span>
        <GrowthLine values={values} />
        <ChevronDown size={18} />
      </summary>
      <div className="oa-ledger">
        <div><span>{ru ? "Сейчас" : "Now"}</span><b>{amount(core.balance)}</b></div>
        {core.history.slice().reverse().map(({ date, balance }) => (
          <div key={date}>
            <span>{date ? date + " UTC" : ru ? "До первого начисления за период" : "Opening balance"}</span>
            <b>{amount(balance)}</b>
          </div>
        ))}
      </div>
    </details>
  );
}
