import { ChevronDown } from "lucide-react";
import { levelForCore } from "@/lib/wishPrice";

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

// Editorial closing balances from SEASON_QUEUE, excluding fractional interest.
// Never use unpublished points to fill gaps or extrapolate past the journal.
const balances = [
  4, 6, 6.9, 7, 7.8, 7.8, 8.8, 9.3, 9.3, 10.3, 13.3, 13.3, 14.3, 16.3, 16.3, 16.3, 17.3, 17.3, 17.3, 18.3, 18.3, 18.3,
];

function publishedDays(days: number[]) {
  return [...new Set(days)].filter((d) => Number.isInteger(d) && d > 0 && d <= balances.length).sort((a, b) => a - b);
}

export function mentorLevel(days: number[]) {
  const last = publishedDays(days).at(-1);
  return last ? levelForCore(balances[last - 1]) : undefined;
}

export function MentorGrowth({ days, ru = true }: { days: number[]; ru?: boolean }) {
  const published = publishedDays(days);
  const last = published.at(-1);
  if (!last) return null;
  const values = published.map((d) => balances[d - 1]);
  const amount = (v: number) => v.toLocaleString(ru ? "ru-RU" : "en-US", { minimumFractionDigits: 2 }) + " $";
  const label = ru ? "День" : "Day";
  return (
    <details className="oa-growth oa-fiction">
      <summary>
        <span>
          <small>{ru ? "Ядро · Данные реалити" : "Core · Fictional data"}</small>
          <strong>{amount(balances[last - 1])}</strong>
          <small>
            {label} {last}
          </small>
        </span>
        <GrowthLine values={values} />
        <ChevronDown size={18} />
      </summary>
      <div className="oa-ledger">
        {published
          .slice()
          .reverse()
          .map((d) => (
            <div key={d}>
              <span>
                {label} {d}
              </span>
              <b>{amount(balances[d - 1])}</b>
            </div>
          ))}
      </div>
    </details>
  );
}
