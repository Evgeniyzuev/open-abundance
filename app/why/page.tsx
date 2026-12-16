import type { Metadata } from "next";
import Link from "next/link";
import { WHY_MORAL, WHY_PROBLEM, WHY_SHORT, WHY_START, WHY_STORY, WHY_STORY_INTRO, WHY_UPDATED, WHY_VALUES } from "@/lib/whyOa";

export const metadata: Metadata = {
  title: "Зачем Open Abundance",
  description: "Коротко о том, что такое Open Abundance, зачем он нужен, какие у нас ценности, и история «Сад» о том, каким может стать мир, где ИИ помогает людям, а не правит ими.",
  alternates: { canonical: "/why" },
  openGraph: { type: "article", title: "Зачем Open Abundance", url: "/why", locale: "ru_RU" }
};

const CTA = "/?utm_source=why&utm_medium=why_page";

export default function WhyPage() {
  return (
    <main className="legal-page">
      <article className="legal-document" lang="ru">
        <header className="legal-document-header">
          <Link className="legal-home-link" href={CTA}>Open Abundance</Link>
          <Link className="legal-home-link" href="/guide">Ответы на вопросы</Link>
        </header>

        <div className="legal-document-title">
          <h1>Зачем Open Abundance</h1>
          <small>Обновлено: {WHY_UPDATED}</small>
        </div>

        <div className="legal-notice">
          {WHY_SHORT.map((text) => <p key={text}>{text}</p>)}
        </div>

        <div className="legal-sections">
          <section>
            <h2>Зачем это всё</h2>
            {WHY_PROBLEM.map((text) => <p key={text}>{text}</p>)}
          </section>

          <section>
            <h2>Во что мы верим</h2>
            <ul>
              {WHY_VALUES.map((value) => <li key={value.title}><strong>{value.title}.</strong> {value.text}</li>)}
            </ul>
          </section>

          <section>
            <h2>История «Сад»</h2>
            <p><em>{WHY_STORY_INTRO}</em></p>
            <p>Представь сверхинтеллект, который сочувствует каждому живому человеку, понимает его желания, страхи и цели. Его цель — сделать жизнь людей такой, какой они сами хотели бы её видеть, а там, где интересы сталкиваются, найти решение с наибольшей пользой для всех. Он может говорить с каждым напрямую, но у него нет ни земли, ни капитала.</p>
          </section>

          {WHY_STORY.map((act) => (
            <section key={act.title}>
              <h3>{act.title}</h3>
              {act.story.map((text) => <p key={text}>{text}</p>)}
              <p><strong>Сегодня в OA:</strong> {act.today}</p>
            </section>
          ))}

          <section>
            <h2>Главное</h2>
            <p>{WHY_MORAL}</p>
          </section>

          <section>
            <h2>С чего начать</h2>
            <ul>{WHY_START.map((text) => <li key={text}>{text}</li>)}</ul>
            <p>Проверить нас можно здесь: <Link href="/reserve">резерв и обязательства</Link>, <Link href="/fund">фонд исполнения желаний</Link>, <Link href="/stories">истории участников</Link>, <Link href="/guide/chto-takoe-open-abundance">что такое Open Abundance</Link>.</p>
            <p>Внутренние награды поощряют участие. Это не инвестиция и не гарантированный доход.</p>
          </section>
        </div>

        <Link className="legal-primary-action" href={CTA}>Начать бесплатно</Link>
      </article>
    </main>
  );
}
