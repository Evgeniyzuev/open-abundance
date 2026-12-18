import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { ArrowRight, Wind } from "lucide-react";
import { why, WHY_VALUES } from "@/lib/whyOa";
import Friday from "./Friday";
import s from "./why.module.css";

export const revalidate = 86400;
export const metadata: Metadata = {
  title: why.title,
  description: why.intro,
  alternates: { canonical: "/why" },
  openGraph: {
    type: "article",
    title: why.title,
    description: why.intro,
    images: ["/why/friday.webp"],
    url: "/why",
    locale: "ru_RU"
  }
};
const home = "/?utm_source=why&utm_medium=why_page";

export default function WhyPage() {
  return (
    <main className={s.page} lang="ru" dir="ltr">
      <nav>
        <Link href={home}>
          <Wind size={24} />
          Open Abundance
        </Link>
        <a href="#today">
          Как это работает <ArrowRight size={16} />
        </a>
      </nav>
      <article>
        <header className={s.hero}>
          <Image
            src="/why/friday.webp"
            alt="На крыше над бухтой мама и дочка натягивают оранжевую бумагу на каркас воздушного змея"
            width={1672}
            height={940}
            unoptimized
            priority
          />
          <div>
            <small>Зачем Open Abundance</small>
            <h1>{why.title}</h1>
            <p>{why.intro}</p>
          </div>
        </header>
        <div className={s.copy}>
          <div className={s.byline}>Художественная история о возможном будущем · 3 минуты</div>
          {why.story.map(({ title, paragraphs, quote }, i) => (
            <section key={title}>
              <small>0{i + 1} / 03</small>
              <h2>{title}</h2>
              {paragraphs.map((p) => (
                <p key={p}>{p}</p>
              ))}
              {quote && <blockquote>{quote}</blockquote>}
            </section>
          ))}
        </div>
        <Image
          className={s.evening}
          src="/why/evening.webp"
          alt="Змей поднялся над морем. Соседи накрывают длинный стол в саду на закате"
          width={1774}
          height={887}
          unoptimized
        />
        <div className={s.copy}>
          <section>
            <small>К чему мы идём</small>
            <h2>А если так сможет каждый?</h2>
            <p>
              В истории Лены всё зависело от того, кто сидел за столом, когда делили выгоду. В ближайшие годы за таким
              столом решится судьба миллионов людей. ИИ может забрать часть работы или целую профессию. У кого останется
              то, что мы научили машины создавать?
            </p>
            <p>
              Представь мир, где с каждым прорывом в автоматизации всё больше людей могут позволить себе дом, лечение и
              время с близкими. Где потерять работу можно, а потерять из-за этого право на достойную жизнь — уже
              немыслимо.
            </p>
            <p>
              У каждого есть свой ИИ. Он помнит, что тебе дорого, пока ты этого хочешь. С твоего разрешения он ищет
              среди миллионов других планов место, где вы могли бы помочь друг другу. Вместе люди строят мастерские,
              открывают клиники и решают, как делить плоды общего труда. А у тебя остаётся право сказать «нет» и выбрать
              совсем другую жизнь.
            </p>
            <p>
              Может быть, однажды дети будут спрашивать, зачем раньше приходилось ждать пенсии, чтобы распоряжаться
              своим временем.
            </p>
          </section>
          <section id="participation">
            <small>Экономика соучастия · наша цель</small>
            <h2>А что достанется тем, кто приносил заказы?</h2>
            <p>
              Представь, что ты каждую осень заказываешь в типографии календарь с семейными фотографиями.
              За десять лет сотни таких заказов помогли купить новую машину. Теперь за день она печатает
              столько, сколько раньше делали за неделю. У тебя дома десять календарей. А кому достанется
              доход от этой машины в следующие десять лет?
            </p>
            <p>
              Мы хотим, чтобы с каждой покупкой в ОА ты автоматически становился совладельцем общего дела.
              Чтобы твой вклад определял, какая часть будущего дохода тебе причитается. Тогда у тебя появится
              ещё одна причина покупать здесь то, что и так нужно.
            </p>
            <p>
              Пока это цель. Сегодня покупка в ОА не даёт доли собственности или права на будущий доход.
              Сначала предстоит определить, чем именно владеют участники, как считать вклад и как защитить их права.
            </p>
          </section>
          <Friday />
          <section id="today">
            <small>Что есть сегодня</small>
            <h2>Начать можно с одной просьбы</h2>
            <p>
              Open Abundance — бесплатное приложение и открытый эксперимент. Запиши желание. Попроси Нову предложить
              посильный шаг или оставь через неё просьбу. Для знакомства нужны два согласия. Подходящий человек может
              найтись не сразу.
            </p>
            <p>
              За часть проверенных заданий начисляется внутренняя награда Core. Её нельзя вывести, передать или вернуть
              деньгами. Для начала пополнять ничего не нужно. Мы не гарантируем работу, доход или исполнение желания.
            </p>
            <details>
              <summary>Семь принципов ОА</summary>
              {WHY_VALUES.map((v) => (
                <p key={v.title}>
                  <strong>{v.title}.</strong> {v.text}
                </p>
              ))}
            </details>
            <Link className={s.cta} href={home}>
              Открыть Open Abundance <ArrowRight size={19} />
            </Link>
          </section>
        </div>
      </article>
      <footer>
        <Link href="/studio">Снять «Моя жизнь через 10 лет»</Link>
        <Link href="/c/ai-future">Обсудить будущее с ИИ</Link>
        <Link href="/guide/ii-i-izobilie">ИИ и изобилие</Link>
        <Link href="/guide/podrabotka-s-ii">Подработка с ИИ</Link>
        <Link href="/guide">Вопросы и ответы</Link>
        <Link href="/reserve">Резерв</Link>
        <Link href="/fund">Фонд желаний</Link>
        <Link href="/stories">Истории</Link>
      </footer>
    </main>
  );
}
