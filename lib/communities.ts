// Communities: the open projects of the «Проекты» tab, each with its own page /c/<slug>,
// a feed of posts with flairs, one-tap membership and tasks. The project row (title, short
// description, tasks, members) lives in public.projects; the longer mission, values, facts and
// icon live here, in Russian and English (other languages read the English text).

export type CommunityLang = "ru" | "en";
export type CommunityFlair = "question" | "idea" | "help" | "done";
export type CommunityIcon = "vote" | "shield" | "hands" | "bot" | "wallet" | "home" | "store";

type Pair<T> = Record<CommunityLang, T>;

export type CommunityContent = {
  id: string;
  slug: string;
  icon: CommunityIcon;
  color: string;
  title: Pair<string>;
  tagline: Pair<string>;
  mission: Pair<string>;
  values: Pair<string[]>;
  facts: Pair<string[]>;
};

export const COMMUNITY_FLAIRS: CommunityFlair[] = ["question", "idea", "help", "done"];

export const FUTURE_SLUG = "ai-future";
export const FUTURE_COVERS = [
  { id: "friday", url: "/why/friday.webp", alt: { ru: "Мама и дочка мастерят змея над бухтой", en: "Making a kite together above the bay" } },
  { id: "garden", url: "/why/garden.webp", alt: { ru: "Курьер у апельсинового дерева", en: "A courier by an orange tree" } },
  { id: "workshop", url: "/why/workshop.webp", alt: { ru: "Мастерская под деревьями", en: "A workshop under the trees" } },
  { id: "evening", url: "/why/evening.webp", alt: { ru: "Ужин соседей в саду на закате", en: "Neighbours sharing dinner at sunset" } }
];

export function communityCover(slug: string, id: unknown) {
  return slug === FUTURE_SLUG ? FUTURE_COVERS.find((item) => item.id === id) : undefined;
}

export const futureUi = {
  ru: {
    title: "Будущее с ИИ",
    prompt: "Представь обычный день через пять лет. Что благодаря ИИ стало доступно многим? А что изменилось лично для тебя?",
    example: "Например, у каждого ребёнка есть бесплатный репетитор. А мы с сыном по вечерам снова играем в шахматы. Что бы вы делали вместе?",
    pictures: "Выбери иллюстрацию",
    public: "Пост с твоим именем будет виден в ленте и сообществе, в том числе без входа. Не указывай личные данные.",
    open: "Читать и обсуждать в «Будущем с ИИ»",
    alternative: "Можно выбрать другую тему и опубликовать пост в своём блоге. Если пост уже есть, сразу переходи к проверке.",
    published: "Пост опубликован. Теперь можно проверить задание.",
    read: "Открыть мой пост",
    comment: "Найди в «Будущем с ИИ» идею, которая тебя зацепила. Что бы ты добавил или с чем поспорил?"
  },
  en: {
    title: "Our future with AI",
    prompt: "Picture an ordinary day five years from now. What has AI made possible for many people? What changed for you personally?",
    example: "For example, every child has a free tutor. My son and I play chess again in the evenings. What would you do together?",
    pictures: "Choose an illustration",
    public: "Your name and post will be visible in the feed and community, even without signing in. Leave out personal details.",
    open: "Join the discussion in Our future with AI",
    alternative: "You can also post about another topic on your blog. If you have already posted, go straight to the check.",
    published: "Published. You can now check the task.",
    read: "View my post",
    comment: "Find an idea in Our future with AI that caught your attention. What would you add or question?"
  }
};

export const COMMUNITIES: CommunityContent[] = [
  {
    id: "9b0f4180-3c42-4a4f-8f52-9a2d9adf1008",
    slug: FUTURE_SLUG,
    icon: "bot",
    color: "#6353c7",
    title: { ru: futureUi.ru.title, en: futureUi.en.title },
    tagline: {
      ru: "Каким станет твой обычный день? Что ИИ может сделать доступным для всех?",
      en: "How would your day change? What could AI bring within everyone’s reach?"
    },
    mission: {
      ru: "Если ИИ справится с работой за четыре дня, кому достанется пятница? Обсуждаем, как разделить выигранное время, деньги и свободу. Делись мечтами, возражениями и тем, что уже удалось попробовать.",
      en: "If AI helps us finish a week’s work in four days, who gets Friday? Tell us how to share the time, money and freedom we gain. Bring your hopes, objections and experiments."
    },
    values: {
      ru: ["Начни с примера из жизни.", "Сомнения так же важны, как мечты.", "Спроси собеседника, что важно для него."],
      en: ["Start with an everyday example.", "Doubts matter as much as dreams.", "Ask what matters to the other person."]
    },
    facts: {
      ru: ["Читать посты можно без регистрации.", "У каждого поста своя ветка комментариев.", "Две истории ОА о пятнице и саде художественные."],
      en: ["Anyone can read the posts.", "Each post has its own discussion.", "The OA stories about Friday and the garden are fiction."]
    }
  },
  {
    id: "9b0f4180-3c42-4a4f-8f52-9a2d9adf1001",
    slug: "voting",
    icon: "vote",
    color: "#3b5bdb",
    title: { ru: "Независимое проверяемое голосование", en: "Independent Verifiable Voting" },
    tagline: {
      ru: "Решения, которые нельзя тайно подделать или захватить через повестку.",
      en: "Decisions nobody can secretly fake or capture through the agenda."
    },
    mission: {
      ru: "Мы строим голосование, которому не нужно верить на слово. Каждый может проверить правила, подсчёт и итог, но никто не видит, кто как голосовал. Начинаем с решений внутри Open Abundance: названия, правила сообществ, куда направить общий котёл. Работающий образец потом сможет взять любое сообщество, город или организация.",
      en: "We are building voting you don't have to take on trust. Anyone can check the rules, the count and the result, yet nobody can see who voted how. We start with decisions inside Open Abundance: names, community rules, where a shared pot goes. Any community, city or organisation can later take the working model."
    },
    values: {
      ru: [
        "Проверяемость вместо доверия: итог можно перепроверить без доступа к серверу.",
        "Тайна голоса: голос нельзя купить или выбить давлением, потому что никто не может доказать, как ты голосовал.",
        "Открытая повестка: вопрос, собравший достаточно подписей, выходит на голосование сам, и один человек не может его заблокировать.",
        "Один человек, один голос с весом за вклад: вес растёт от уровня, заработанного действиями, но не больше чем примерно в 2 раза.",
        "Время на решение: новое правило вступает в силу с задержкой, чтобы каждый успел увидеть изменение и решить, оставаться ли."
      ],
      en: [
        "Verifiability over trust: the result can be rechecked without access to the server.",
        "Secret ballot: a vote can't be bought or forced, because nobody can prove how you voted.",
        "Open agenda: a question with enough signatures goes to a vote by itself, and no single person can block it.",
        "One person, one vote, weighted by contribution: weight grows with the level earned by actions, but by no more than about 2x.",
        "Time to decide: a new rule takes effect after a delay, so everyone sees the change and decides whether to stay."
      ]
    },
    facts: {
      ru: [
        "«Движение пяти звёзд» в Италии голосовало онлайн, но сломалось не на подсчёте: повестку и платформу контролировала одна компания.",
        "MACI в Ethereum позволяет проверить итог, но не даёт доказать, как ты голосовал, поэтому покупать голоса бессмысленно.",
        "В Швейцарии вопрос выходит на общенациональное голосование, если граждане собрали 100 000 подписей.",
        "Бюджет участия придумали в Порту-Алегри (Бразилия) в 1989 году: жители сами решают, на что тратить часть городского бюджета.",
        "В Open Abundance главный механизм — выбор, а не общее голосование: система предлагает разные правила, а люди выбирают, что им ближе, как магазин."
      ],
      en: [
        "Italy's Five Star Movement voted online, but it broke not on counting: one company controlled the agenda and the platform.",
        "MACI on Ethereum lets anyone check the result but prevents proving how you voted, so buying votes is pointless.",
        "In Switzerland a question goes to a national vote once citizens collect 100,000 signatures.",
        "Participatory budgeting was born in Porto Alegre, Brazil, in 1989: residents decide how part of the city budget is spent.",
        "In Open Abundance the main mechanism is choice rather than a general vote: the system offers different rules and people pick what suits them, like a shop."
      ]
    }
  },
  {
    id: "9b0f4180-3c42-4a4f-8f52-9a2d9adf1002",
    slug: "sovereignty",
    icon: "shield",
    color: "#0b7285",
    title: { ru: "Суверенитет личности", en: "Personal Sovereignty" },
    tagline: {
      ru: "Твои ключи, данные, навыки, деньги и связи принадлежат тебе, и ты можешь уйти вместе с ними.",
      en: "Your keys, data, skills, money and connections belong to you, and you can leave with them."
    },
    mission: {
      ru: "Платформы и посредники всё чаще решают, что человек может сказать, куда отправить деньги и с кем общаться. Мы собираем простые инструменты и привычки, которые возвращают контроль: запасные каналы связи, ключи, которые не теряются из-за одной ошибки, навыки, которые можно обменять напрямую, и людей, которые помогут. Суверенитет здесь не одиночество, а свобода выбирать, на кого опираться.",
      en: "Platforms and intermediaries increasingly decide what a person may say, where money may go and whom they may talk to. We gather simple tools and habits that give control back: backup channels, keys that one mistake can't lose, skills you can trade directly, and people who will help. Sovereignty here is not solitude but the freedom to choose whom you rely on."
    },
    values: {
      ru: [
        "Право выхода: всё, что ты создал, можно забрать с собой.",
        "Защита от произвола, а не от закона: блокировки, заморозки и потерю ключей предотвращаем, законы соблюдаем.",
        "Самостоятельность через связи: сильнее тот, у кого есть люди, готовые помочь.",
        "Приватность по умолчанию: о тебе знают только то, что ты сам показал.",
        "Простота: инструмент, которым неудобно пользоваться, не защищает."
      ],
      en: [
        "Right to exit: everything you created can leave with you.",
        "Protection from arbitrariness, not from the law: we prevent blocks, freezes and lost keys, and we follow the law.",
        "Independence through connections: the strongest person is the one with people ready to help.",
        "Privacy by default: others know only what you chose to show.",
        "Simplicity: a tool that is awkward to use protects nobody."
      ]
    },
    facts: {
      ru: [
        "Остатки резерва Open Abundance видны всем на публичной странице /reserve, а сам резерв переводится на кошелёк, где для перевода нужно согласие нескольких хранителей.",
        "Эстония выдаёт электронное резидентство человеку из любой страны: с ним можно открыть и вести компанию онлайн.",
        "Ядро (Core) нельзя продать или передать: это личная доля в общем деле, а не товар, который можно отобрать сделкой.",
        "Лестница к признанию: сообщество → общие активы → земля → поселения → договор с государством. Каждая ступень полезна сама по себе."
      ],
      en: [
        "Open Abundance reserve balances are public at /reserve, and the reserve is moving to a wallet that needs several keepers to approve a transfer.",
        "Estonia grants e-residency to people from any country: it lets you start and run a company online.",
        "Core can't be sold or transferred: it is a personal share in a shared venture, not a commodity a deal can take away.",
        "The ladder to recognition: community → shared assets → land → settlements → agreement with a state. Each step is useful on its own."
      ]
    }
  },
  {
    id: "9b0f4180-3c42-4a4f-8f52-9a2d9adf1003",
    slug: "neighbors",
    icon: "hands",
    color: "#2b8a3e",
    title: { ru: "Соседи и взаимопомощь", en: "Neighbors and Mutual Aid" },
    tagline: {
      ru: "Каждую неделю одно доказанное улучшение рядом с тобой.",
      en: "One proven improvement near you every week."
    },
    mission: {
      ru: "Большие перемены складываются из маленьких дел, которые видно. Мы отдаём и одалживаем то, что простаивает, помогаем новичкам, чиним, убираем, учим и показываем результат. Каждое такое дело добавляет доверия, а доверие делает возможными общие покупки, жильё и бизнес.",
      en: "Big change is made of small visible deeds. We give away and lend what sits idle, help newcomers, fix, clean, teach and show the result. Each deed adds trust, and trust makes shared purchases, housing and business possible."
    },
    values: {
      ru: [
        "Дело важнее слов: пост «Сделано» ценнее десяти идей.",
        "Показываем результат: фото, ссылка или слова того, кому помогли.",
        "Малое копится: одно дело в неделю за год превращается в 52.",
        "Никто не один: просить о помощи нормально, «Нужна помощь» тоже вклад.",
        "Дарим без счёта: за помощь соседу благодарят репутацией, а не долгом."
      ],
      en: [
        "Deeds over words: one «Done» post is worth ten ideas.",
        "Show the result: a photo, a link or the words of the person you helped.",
        "Small adds up: one deed a week becomes 52 in a year.",
        "Nobody is alone: asking for help is normal, «Need help» is a contribution too.",
        "Give without keeping score: helping a neighbour earns thanks and reputation, not debt."
      ]
    },
    facts: {
      ru: [
        "В Buy Nothing больше 14 млн человек отдают вещи соседям совсем без денег.",
        "Sarafu в Кении помогал жителям бедных районов торговать друг с другом, когда не хватало шиллингов, в том числе вместе с Красным Крестом.",
        "В Open Abundance уже есть «Что у меня простаивает» и пара дня: Нова находит, у кого есть вещь, которая нужна другому.",
        "Касса взаимопомощи на случай болезни или потери работы — одна из первых общих вещей, которые сообщество может собрать само."
      ],
      en: [
        "Over 14 million people in Buy Nothing give things to neighbours with no money at all.",
        "Sarafu in Kenya helped people in poor areas trade with each other when shillings were short, including with the Red Cross.",
        "Open Abundance already has «What sits idle» and the pair of the day: Nova finds who has the thing someone else needs.",
        "A mutual-aid fund for illness or job loss is one of the first shared things a community can build itself."
      ]
    }
  },
  {
    id: "9b0f4180-3c42-4a4f-8f52-9a2d9adf1004",
    slug: "ownership",
    icon: "bot",
    color: "#7048e8",
    title: { ru: "От страха потерять работу к владению", en: "From Fear of Job Loss to Ownership" },
    tagline: {
      ru: "ИИ забирает работу, но не потребности. Переходим от зарплаты к совладению.",
      en: "AI takes jobs, not needs. We move from wages to co-ownership."
    },
    mission: {
      ru: "Автоматизация уберёт много рабочих мест, но людям по-прежнему нужны еда, жильё, забота и смысл. Мы ищем и пробуем пути, где человек не только продаёт своё время, а становится совладельцем: через Ядро, общие котлы, кооперативы и свою мастерскую в Маркете. Ближайшая цель — второй источник опоры рядом с работой, который закрывает 20–30% расходов.",
      en: "Automation will remove many jobs, but people still need food, housing, care and meaning. We look for and test paths where a person does more than sell time and becomes a co-owner: through Core, shared pots, cooperatives and their own workshop in the Market. The near goal is a second pillar beside a job that covers 20–30% of expenses."
    },
    values: {
      ru: [
        "Владение важнее зарплаты.",
        "Доход за вклад: равный доступ к возможностям, а не безусловная выплата.",
        "Второй источник опоры: не бросаем работу, а растим то, что её дополняет.",
        "Покупатель и работник становятся совладельцами автоматически.",
        "ИИ работает на людей: всё, что можно, автоматизируем, а выгоду делим через Ядро."
      ],
      en: [
        "Ownership over wages.",
        "Income for contribution: equal access to opportunity, not an unconditional payout.",
        "A second pillar: we don't quit jobs, we grow what complements them.",
        "Buyers and workers become co-owners automatically.",
        "AI works for people: we automate whatever we can and share the gain through Core."
      ]
    },
    facts: {
      ru: [
        "Mondragon в Испании объединяет десятки тысяч работников-совладельцев, а разрыв зарплат внутри ограничен правилами.",
        "Bosch и Patagonia принадлежат фондам: компанию нельзя продать или поделить, прибыль работает на миссию.",
        "WIR в Швейцарии с 1934 года: около 60 тысяч малых фирм кредитуют друг друга без банков, и сеть сильнее всего работает в кризис, когда денег мало.",
        "В Sardex на Сардинии брокеры сводят покупателей и продавцов; в Open Abundance эту роль играет ИИ.",
        "«Ядро за поставки»: пекарня или мастерская получает Ядро постепенно, по мере того как поставляет продукцию сообществу.",
        "Покупка у Open Abundance сразу добавляет покупателю долю в Ядре."
      ],
      en: [
        "Mondragon in Spain unites tens of thousands of worker-owners, and the pay gap inside is capped by its rules.",
        "Bosch and Patagonia belong to foundations: the company can't be sold or split, profits serve the mission.",
        "WIR in Switzerland since 1934: about 60,000 small firms lend to each other without banks, and the network works best in crises, when money is scarce.",
        "In Sardex on Sardinia brokers match buyers and sellers; in Open Abundance AI plays that role.",
        "«Core for supplies»: a bakery or workshop receives Core gradually as it supplies the community.",
        "Buying from Open Abundance immediately adds a share of Core to the buyer."
      ]
    }
  },
  {
    id: "9b0f4180-3c42-4a4f-8f52-9a2d9adf1005",
    slug: "debt",
    icon: "wallet",
    color: "#e8590c",
    title: { ru: "Долги и дорогой кредит", en: "Debt and Expensive Credit" },
    tagline: {
      ru: "Бедным жить дороже. Учимся занимать без процентов и гасить долги вместе.",
      en: "Being poor is expensive. We learn to borrow without interest and clear debts together."
    },
    mission: {
      ru: "Когда денег мало, всё становится дороже: кредит под высокий процент, просрочки, штрафы. Один удар, болезнь или увольнение, отбрасывает на годы. Мы собираем способы выйти из этой ловушки вместе: беспроцентные покупки под доход Ядра, взаимозачёт долгов, общая касса на случай беды и честный разбор, какие долги гасить первыми.",
      en: "When money is short everything costs more: high-interest loans, late fees, penalties. One blow, an illness or a layoff, sets you back for years. We gather ways out of this trap together: interest-free purchases backed by Core income, mutual debt set-off, a shared fund for hard times and an honest look at which debts to repay first."
    },
    values: {
      ru: [
        "Без стыда: долги бывают у всех, здесь их не обсуждают с осуждением.",
        "Без процентов между своими.",
        "Взаимозачёт прежде денег: сначала гасим встречные долги, деньги нужны только на остаток.",
        "Подушка общая: вместе проще пережить удар, чем по одному.",
        "Никаких обещаний быстрого заработка."
      ],
      en: [
        "No shame: everyone can have debts, nobody here judges.",
        "No interest between members.",
        "Set-off before money: mutual debts cancel first, money covers only the rest.",
        "A shared cushion: a blow is easier to survive together than alone.",
        "No promises of quick money."
      ]
    },
    facts: {
      ru: [
        "Типичный заём «до зарплаты» в США стоит $15 за каждые $100 на две недели: это почти 400% годовых.",
        "Кредитные союзы принадлежат своим членам, а не акционерам; по миру в них состоят сотни миллионов человек.",
        "В Словении в 2020 году за три месяца обязательный взаимозачёт погасил €12 млн долгов между фирмами без переводов денег.",
        "«Аванс от Ядра» позволяет купить в рассрочку. Остаток цены погашается из дохода ядра без процентов и штрафов."
      ],
      en: [
        "A typical US payday loan costs $15 per $100 for two weeks: almost 400% a year.",
        "Credit unions belong to their members, not shareholders; hundreds of millions of people worldwide are members.",
        "In Slovenia in 2020 mandatory set-off cleared €12 million of debts between firms in three months without moving money.",
        "Core Advance lets you buy in installments. Core income repays the outstanding amount without interest or penalties."
      ]
    }
  },
  {
    id: "9b0f4180-3c42-4a4f-8f52-9a2d9adf1006",
    slug: "housing",
    icon: "home",
    color: "#c2255c",
    title: { ru: "Жильё по карману", en: "Affordable Housing" },
    tagline: {
      ru: "Аренда съедает половину дохода. Ищем, как жить дешевле вместе.",
      en: "Rent eats half of income. We look for ways to live cheaper together."
    },
    mission: {
      ru: "Жильё — самая большая статья расходов у большинства людей, и оно дорожает быстрее зарплат. Мы собираем то, что работает уже сейчас: совместная аренда и соседи по интересам, обмен жильём на время, общие закупки для дома. Дальше — жилищные кооперативы и дома, которые принадлежат жильцам, а не спекулянтам.",
      en: "Housing is the biggest expense for most people, and it grows faster than wages. We gather what works today: shared rent and like-minded housemates, home swaps, pooled purchases for the home. Next come housing cooperatives and homes owned by residents, not speculators."
    },
    values: {
      ru: [
        "Дом для жизни, а не для спекуляции.",
        "Вместе дешевле: общая аренда, общие закупки, общий ремонт.",
        "Честные условия: прозрачные договорённости, без скрытых платежей.",
        "Сначала малое: одна комната, один обмен, одна общая покупка."
      ],
      en: [
        "A home is for living, not speculation.",
        "Cheaper together: shared rent, pooled purchases, shared repairs.",
        "Fair terms: transparent agreements, no hidden fees.",
        "Start small: one room, one swap, one pooled purchase."
      ]
    },
    facts: {
      ru: [
        "В Вене около 60% жителей живут в муниципальном или субсидированном жилье, и аренда там заметно ниже, чем в других столицах Европы.",
        "Mietshäuser Syndikat в Германии выкупил больше 150 домов: их нельзя продать, жильцы управляют сами.",
        "Общинные земельные трасты в США и Великобритании держат землю в общей собственности, поэтому дома на ней остаются доступными десятилетиями.",
        "Если на жильё уходит больше 30% дохода, экономисты считают это перегрузкой."
      ],
      en: [
        "About 60% of Vienna residents live in municipal or subsidised housing, and rents there are well below other European capitals.",
        "Mietshäuser Syndikat in Germany has bought over 150 houses: they can't be sold and residents run them.",
        "Community land trusts in the US and UK hold land in common, so homes on it stay affordable for decades.",
        "Economists call spending more than 30% of income on housing a burden."
      ]
    }
  },
  {
    id: "9b0f4180-3c42-4a4f-8f52-9a2d9adf1007",
    slug: "middlemen",
    icon: "store",
    color: "#1971c2",
    title: { ru: "Без лишних посредников", en: "Fewer Middlemen" },
    tagline: {
      ru: "Такси, маркетплейсы и доставка берут 20–30%. Покупаем и продаём напрямую.",
      en: "Taxi apps, marketplaces and delivery take 20–30%. We buy and sell directly."
    },
    mission: {
      ru: "Платформы-посредники забирают большую долю с каждой поездки, заказа и продажи, а уйти от них трудно, потому что там все клиенты. Мы переносим сделки туда, где комиссия низкая, а правила решают сами участники: в Маркет Open Abundance, в мастерские участников и в платформенные кооперативы, где сервис принадлежит работникам.",
      en: "Intermediary platforms take a large cut of every ride, order and sale, and leaving is hard because all the customers are there. We move deals to places with low fees where members set the rules: the Open Abundance Market, members' workshops and platform cooperatives owned by their workers."
    },
    values: {
      ru: [
        "Платим тому, кто сделал работу, а не тому, кто стоит между.",
        "Правила площадки решают её участники.",
        "Репутация переносима: твоя история сделок принадлежит тебе.",
        "Напрямую, но безопасно: сделка через защищённую оплату Маркета, а не «переведи на карту»."
      ],
      en: [
        "Pay the person who did the work, not the one standing in between.",
        "A platform's members set its rules.",
        "Portable reputation: your deal history belongs to you.",
        "Direct but safe: deals go through the Market's protected payment, not «send it to my card»."
      ]
    },
    facts: {
      ru: [
        "The Drivers Cooperative в Нью-Йорке принадлежит самим водителям: прибыль остаётся у них, а не у акционеров.",
        "Stocksy United — фотобанк-кооператив: фотографы в нём совладельцы и получают половину и больше от каждой продажи.",
        "Магазины приложений годами брали 30% с каждой покупки внутри приложения.",
        "В Маркете Open Abundance оплата сначала удерживается, и продавец получает деньги после выдачи товара или услуги."
      ],
      en: [
        "The Drivers Cooperative in New York is owned by its drivers: profit stays with them, not shareholders.",
        "Stocksy United is a stock-photo cooperative: photographers are co-owners and get half or more of each sale.",
        "App stores took 30% of every in-app purchase for years.",
        "In the Open Abundance Market payment is held first and the seller is paid after delivery."
      ]
    }
  }
];

export const COMMUNITY_RULES: Pair<string[]> = {
  ru: [
    "Сначала дело: предлагаешь, предложи и первый шаг.",
    "Спорим с идеями, а не с людьми. Без оскорблений и травли.",
    "Без рекламы, ссылок на заработок и обещаний дохода.",
    "Решения по согласию: предложение проходит, если нет обоснованных возражений.",
    "Вне партий: обсуждаем инструменты, а не агитируем за кандидатов."
  ],
  en: [
    "Deeds first: if you propose something, propose a first step too.",
    "Argue with ideas, not people. No insults or harassment.",
    "No ads, money-making links or income promises.",
    "Consent decisions: a proposal passes if there are no reasoned objections.",
    "Non-partisan: we discuss tools, we don't campaign for candidates."
  ]
};

const UI = {
  ru: {
    communities: "Сообщества",
    communitiesLead: "Люди, которые вместе решают общие проблемы: обсуждают, предлагают шаги и показывают сделанное.",
    members: "участников",
    posts: "постов",
    join: "Вступить",
    joined: "Вы в сообществе",
    leave: "Выйти",
    signIn: "Войти, чтобы участвовать",
    feed: "Лента",
    tasks: "Задачи",
    about: "О сообществе",
    best: "Лучшее",
    newest: "Новое",
    all: "Все",
    mission: "Миссия",
    values: "Ценности",
    facts: "Интересно знать",
    rules: "Правила",
    noPosts: "Пока нет постов. Задайте вопрос, предложите идею или покажите сделанное.",
    noTasks: "Задач пока нет. Предложите первую постом с меткой «Идея».",
    titlePlaceholder: "Заголовок (необязательно)",
    bodyPlaceholder: "О чём хотите поговорить?",
    publish: "Опубликовать",
    publishing: "Публикуем…",
    publishFailed: "Не получилось опубликовать",
    comments: "комментариев",
    openTasks: "Задачи можно взять во вкладке «Тропы» → «Создавать».",
    back: "Все сообщества",
    flair: { question: "Вопрос", idea: "Идея", help: "Нужна помощь", done: "Сделано" } as Record<CommunityFlair, string>,
    joinFirst: "При первой публикации ты вступаешь в сообщество."
  },
  en: {
    communities: "Communities",
    communitiesLead: "People solving shared problems together: discussing, proposing steps and showing what got done.",
    members: "members",
    posts: "posts",
    join: "Join",
    joined: "You're a member",
    leave: "Leave",
    signIn: "Sign in to take part",
    feed: "Feed",
    tasks: "Tasks",
    about: "About",
    best: "Best",
    newest: "New",
    all: "All",
    mission: "Mission",
    values: "Values",
    facts: "Good to know",
    rules: "Rules",
    noPosts: "No posts yet. Ask a question, suggest an idea or show something you did.",
    noTasks: "No tasks yet. Suggest the first one with an «Idea» post.",
    titlePlaceholder: "Title (optional)",
    bodyPlaceholder: "What do you want to talk about?",
    publish: "Publish",
    publishing: "Publishing…",
    publishFailed: "Couldn't publish",
    comments: "comments",
    openTasks: "Pick up tasks under «Trails» → «Create».",
    back: "All communities",
    flair: { question: "Question", idea: "Idea", help: "Need help", done: "Done" } as Record<CommunityFlair, string>,
    joinFirst: "Posting adds you to the community"
  }
};

export type CommunityUi = (typeof UI)["en"];

export function communityLang(locale: string | null | undefined): CommunityLang {
  return locale === "ru" ? "ru" : "en";
}

export function communityUi(locale: string | null | undefined): CommunityUi {
  return UI[communityLang(locale)];
}

export function communityBySlug(slug: string): CommunityContent | null {
  return COMMUNITIES.find((community) => community.slug === slug) ?? null;
}

export function communityById(id: string | null | undefined): CommunityContent | null {
  if (!id) return null;
  return COMMUNITIES.find((community) => community.id === id) ?? null;
}

export function isCommunityFlair(value: unknown): value is CommunityFlair {
  return typeof value === "string" && (COMMUNITY_FLAIRS as string[]).includes(value);
}

/** Reads a {"ru": …, "en": …} JSON text from the catalog in the viewer's language, English as fallback. */
export function pickJsonText(value: unknown, locale: string | null | undefined): string {
  if (!value || typeof value !== "object" || Array.isArray(value)) return typeof value === "string" ? value : "";
  const record = value as Record<string, unknown>;
  const text = record[locale ?? ""] ?? record.en ?? record.ru;
  return typeof text === "string" ? text : "";
}

export type CommunityPostScoreInput = { likes: number; comments: number; publishedAt: string | null; createdAt: string };

/**
 * «Best» order: likes and comments (a comment counts double, it is more effort) with gravity by age,
 * so a fresh post with a couple of reactions can pass an old one with many, like Reddit's hot ranking.
 */
export function communityPostScore(post: CommunityPostScoreInput, now = Date.now()): number {
  const time = Date.parse(post.publishedAt ?? post.createdAt);
  const ageHours = Number.isFinite(time) ? Math.max(0, (now - time) / 3_600_000) : 0;
  return (1 + post.likes + 2 * post.comments) / Math.pow(ageHours + 2, 1.5);
}
