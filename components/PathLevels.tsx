"use client";

import { useEffect, useRef, useState } from "react";
import { useUserContext } from "@/components/UserProvider";
import { CORE_LEVEL_THRESHOLDS } from "@/lib/wishPrice";

const levels = [0, ...CORE_LEVEL_THRESHOLDS];

export default function PathLevels({ current }: { current: number }) {
  const { t, locale } = useUserContext();
  const rail = useRef<HTMLDivElement>(null);
  const [selected, setSelected] = useState(current);
  const label = (n: number) => t("journey.level", { level: n });
  useEffect(() => {
    const row = rail.current;
    if (!row) return;
    const center = () => {
      const node = row.children[selected] as HTMLElement | undefined;
      if (node) row.scrollLeft = node.offsetLeft - (row.clientWidth - node.clientWidth) / 2;
    };
    center();
    const observer = new ResizeObserver(center);
    observer.observe(row);
    return () => observer.disconnect();
  }, [selected]);

  return <section className="path-levels" dir="ltr">
    <div className="path-level-row" ref={rail}>
      {levels.map((threshold, n) => <button key={n} type="button"
        aria-label={`${label(n)} · ${threshold.toLocaleString(locale)} Core`}
        aria-current={current === n ? "step" : undefined}
        aria-pressed={selected === n}
        data-reached={n <= current}
        onClick={() => setSelected(n)}>
        <span>{n < current ? "✓ " : ""}{n}</span>
      </button>)}
    </div>
    <output>{label(selected)} · {levels[selected]?.toLocaleString(locale)} Core</output>
  </section>;
}
