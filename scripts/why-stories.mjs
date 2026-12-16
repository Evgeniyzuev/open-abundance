// Generates a single atomic SQL statement. No credentials or database connection.
// Existing publications keep their text, ids, dates, reactions and moderation status.
import { why } from "../lib/whyOa.ts";
import { whyStories } from "../lib/whyStories.ts";

const garden = `Первый человек, которому помог сверхинтеллект, потребовал, чтобы тот от него отстал.

— У меня через двенадцать минут доставка, а ты спрашиваешь, о чём я мечтаю. Ты мне лучше скажи, где сейчас колесо выправить.

Оказалось, в двух дворах от него. В конце переулка под апельсиновым деревом сидела женщина, которая тридцать лет собирала велосипеды. У неё был ключ для спиц. И как раз вскипел чайник.

Так в нашем рассказе о будущем начался Сад.

У сверхинтеллекта не было ни земли, ни капитала. Он умел слушать и, если оба человека разрешали, знакомить их. Своё первое большое открытие он сделал за неделю. Порой между «у меня всё пропало» и «давай, я покажу» было всего два двора.

Через год в городе закрыли сортировочный цех. Машины разбирали посылки за час. Люди, которые учили их этому, получили расчёт. Хозяин позвал сверхинтеллект на открытие новой линии и спросил, как ему нравится результат.

— А кого вы спросили, стало ли лучше?

Хозяин был человек азартный. Дал ему год и пустой склад. Бывшие сотрудники принесли туда инструменты. Курьер рассказал, сколько велосипедов каждую неделю простаивает в ожидании ремонта. Женщина из переулка взялась учить.

К весне мастерская уже справлялась с заказами нескольких районов. Купили первый станок. И тут поссорились. Одни хотели делить прибыль, другие — сократить смены. Сверхинтеллект посчитал и предложил всем уходить на два часа раньше.

— Мне эти два часа как раз и нужны, — сказала одна из мастериц. — У сына в сентябре общежитие оплачивать.

В тот вечер в журнале появилась первая запись об ошибке. «Я спросил, чего вы хотите в среднем. Такого человека в мастерской нет».

Договорились, что каждый сможет выбрать деньги или время в пределах своей доли экономии. Расчёты открыли всей команде. Договорились и о том, как уйти, если однажды правила перестанут устраивать.

Десять лет спустя на месте пустыря за складом шумел сад. Вечером в мастерскую зашла девушка с кривым колесом. Великий сверхинтеллект нашёл ей мастера за долю секунды.

— Оставить до утра? — спросила она.

Мастер сдвинул кружку, освобождая место у верстака. На крючке за его спиной висел старый оранжевый рюкзак.

— А хочешь сама научиться?

Вот каким мы представляем Open Abundance. Пока можно начать с одной просьбы, знакомства по взаимному согласию или предложения помощи. Всё остальное в этой истории — возможное будущее.

Какое умение ты с удовольствием передал бы кому-нибудь за чашкой чая?`;

export const posts = [
  {
    ...whyStories.friday,
    title: why.title,
    body: [
      why.intro,
      "Художественная история о возможном будущем.",
      ...why.story.flatMap((s) => [...s.paragraphs, s.quote]),
      "А на что бы ты потратил свободную пятницу, если бы доход остался прежним?"
    ]
      .filter(Boolean)
      .join("\n\n")
  },
  { ...whyStories.garden, title: "Сад. Два двора до мечты", body: garden }
];

const sql = (s) => "'" + s.replaceAll("'", "''") + "'";
export function publicationSql() {
  const values = posts
    .map(
      (p, i) => `(${13 + i}, ${sql(p.key)}, ${sql(p.title)}, ${sql(p.body)}, ${sql(JSON.stringify(p.pictures))}::jsonb)`
    )
    .join(",\n");
  return `with stories(n,k,title,body,pictures) as (values ${values}),
  inserted as (
    insert into public.feed_posts(source_key,author_label,post_type,status,visibility,title,body,published_at)
    select k,'Abundance System','abundance_story','published','public',title,body,now() - (n-13)*interval '1 second'
    from stories on conflict do nothing returning id,source_key,body,author_label
  ), translations as (
    insert into public.feed_post_translations(post_id,locale,author_name,body)
    select id,'ru',author_label,body from inserted
  ), metadata as (
    insert into public.feed_system_story_metadata(post_id,system_account_key,series_key,series_order,story_kind,evidence_status)
    select id,'abundance_system','abundance_system_basics',n,'mixed','editorial' from inserted join stories on source_key=k
  ), pictures as (
    insert into public.feed_post_media(post_id,media_type,media_url,alt_text,sort_order,metadata)
    select id,'image',pic->>0,jsonb_build_object('ru',pic->>1),idx-1,jsonb_build_object('origin','editorial')
    from inserted join stories on source_key=k cross join lateral jsonb_array_elements(stories.pictures) with ordinality as a(pic,idx)
  ) select id,source_key from inserted;`;
}
