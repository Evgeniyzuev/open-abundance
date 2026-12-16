"use client";

import { useState } from "react";
import { why } from "@/lib/whyOa";
import styles from "./why.module.css";

export default function Friday() {
  const [selected, select] = useState<number | null>(null);
  const choice = selected === null ? null : why.choices[selected];
  return (
    <section className={styles.friday} id="friday">
      <small>Твоя пятница</small>
      <h2>Если бы у тебя появился свободный день без потери дохода…</h2>
      <p>Чего бы тебе хотелось больше всего?</p>
      <div className={styles.options}>
        {why.choices.map(({ label }, i) => (
          <button key={label} type="button" aria-pressed={i === selected} onClick={() => select(i)}>
            {label}
          </button>
        ))}
      </div>
      <div aria-live="polite">
        {choice && (
          <div className={styles.answer}>
            <p>{choice.future}</p>
            <strong>С чего можно начать сегодня</strong>
            <p>{choice.step}</p>
          </div>
        )}
      </div>
      <span>Выбор остаётся на этой странице.</span>
    </section>
  );
}
