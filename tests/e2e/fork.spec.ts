import { expect, test } from "@playwright/test";

test("guest can try a morning privately and then take the original route", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto("/fork", { waitUntil: "domcontentloaded" });
  const button = (name: string) => page.getByRole("button", { name, exact: true });
  const saved = () => page.evaluate(() => localStorage.getItem("oa.fork.v1"));
  const fits = () => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);

  await expect(button("12 выборов с Алиной")).toBeEnabled();
  await button("Попробовать прямо сейчас →").click();
  await button("Снять кино").click();
  await button("Не моё").click();
  await expect(page.getByText(/можно попробовать другое/i)).toBeVisible();
  await button("Выбрать другое утро").click();
  await button("Для начала выспаться").click();
  await button("Пока не знаю").click();
  await expect(page.getByText(/оставить этот вопрос открытым/)).toBeVisible();
  expect(await saved()).toBeNull();
  expect(await fits()).toBe(true);

  await button("12 выборов с Алиной →").click();
  for (let i = 1; i <= 12; i++) {
    await expect(page.getByRole("progressbar")).toHaveAttribute("value", String(i));
    await page.locator("main button:has(img)").first().click();
  }
  await expect(page.getByRole("heading", { name: "Две пробы по твоим выборам" })).toBeVisible();
  await button("Да, ещё немного").click();
  await expect(button("Попробовать ещё раз")).toBeVisible();
  await page.locator('button[aria-pressed="false"]').click();
  await expect(button("Да, ещё немного")).toBeVisible();
  await expect(page.locator("main article")).toHaveCount(3);
  expect(await saved()).toEqual("0".repeat(12));
  expect(await fits()).toBe(true);
});

test("freedom story keeps decisions private and leaves the route intact", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  const writes: string[] = [];
  page.on("request", (r) => {
    if (r.method() === "POST" && /\/api\/(wishes|ai)\b/.test(r.url())) writes.push(r.url());
  });
  await page.addInitScript(() => localStorage.setItem("oa.fork.v1", "012"));
  await page.goto("/fork#freedom", { waitUntil: "domcontentloaded" });
  const story = page.getByRole("dialog");
  const click = (name: string) => story.getByRole("button", { name, exact: true }).click();
  await expect(story).toBeVisible();
  await expect(story.locator("audio")).toHaveJSProperty("paused", true);
  await click("Включить музыку");
  await expect(story.locator("audio")).toHaveJSProperty("paused", false);
  await click("Выключить музыку");
  await click("Дальше →");
  await click("Создать что-то своё");
  await expect(story.getByText(/Первая попытка/)).toBeVisible();
  await click("Назад");
  await click("Пойти куда потянет");
  await click("Дальше →");
  await click("Кого-то близкого");
  await click("Дальше →");
  await click("Не моё");
  await expect(story.getByRole("textbox")).toHaveCount(0);
  await click("Попробовать другой вариант");
  await click("Создать что-то своё");
  await click("Дальше →");
  await click("Побыть наедине с собой");
  await click("Дальше →");
  await click("Хочу попробовать");
  await expect(story.getByRole("textbox")).toHaveValue(/самостоятельно/);
  await story.getByRole("textbox").fill("Снять маленький фильм");
  await click("Подготовить вопрос Нове");
  await expect(story.getByText(/Снять маленький фильм\. Предложи/)).toBeVisible();
  expect(await story.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
  await click("Закрыть историю");
  await expect(story).toHaveCount(0);
  await expect(page.getByRole("progressbar")).toHaveAttribute("value", "4");
  expect(await page.evaluate(() => localStorage.getItem("oa.fork.v1"))).toBe("012");
  expect(writes).toEqual([]);
});

test("signed-in story submits only the confirmed private title", async ({ page }) => {
  test.skip(!process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY, "Requires a build with the Supabase browser client");
  const project = new URL(
    process.env.NEXT_PUBLIC_SUPABASE_URL || "https://bsikxrsguwketlloflgi.supabase.co",
  ).hostname.split(".")[0];
  const requests: unknown[] = [];
  await page.setViewportSize({ width: 390, height: 844 });
  await page.route("**/*.supabase.co/**", (route) => route.abort());
  await page.route("**/api/**", async (route) => {
    if (new URL(route.request().url()).pathname === "/api/wishes") {
      requests.push(route.request().postDataJSON());
      await route.fulfill({ json: { wish: { id: "local-test" } } });
    } else await route.fulfill({ json: {} });
  });
  await page.addInitScript(
    (key) => {
      localStorage.setItem(
        key,
        JSON.stringify({
          access_token: "mock",
          refresh_token: "mock",
          expires_at: Math.floor(Date.now() / 1000) + 3600,
          user: { id: "local-test", user_metadata: {} },
        }),
      );
    },
    "sb-" + project + "-auth-token",
  );
  await page.goto("/fork", { waitUntil: "domcontentloaded" });
  const click = (name: string) => page.getByRole("button", { name, exact: true }).click();
  await expect(page.getByRole("button", { name: "12 выборов с Алиной" })).toBeEnabled();
  await click("Примерить свободный день →");
  await click("Дальше →");
  await click("Никуда не спешить");
  await click("Дальше →");
  await click("Решить по ходу дня");
  await click("Дальше →");
  await click("Оставить как желание");
  await page.getByRole("textbox").fill("Тихое утро");
  expect(requests).toEqual([]);
  await click("Сохранить в мои желания · лично");
  await expect(page.getByRole("button", { name: "Сохранено в личных желаниях" })).toBeDisabled();
  expect(requests).toEqual([{ title: "Тихое утро", visibility: "private", publishToFeed: false }]);
});

test("story controls leave the scene counter on one line on a narrow phone", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await page.goto("/fork#freedom", { waitUntil: "domcontentloaded" });
  const story = page.getByRole("dialog");
  await expect(story.getByRole("button", { name: "Закрыть историю" })).toHaveCSS("width", "44px");
  const counter = story.getByText("1 / 6", { exact: true });
  await expect(counter).toHaveCSS("white-space", "nowrap");
  expect(await counter.evaluate(el => el.clientHeight <= Math.ceil(parseFloat(getComputedStyle(el).lineHeight)))).toBe(true);
});

test("the second chapter remembers the day but leaves all directions open", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto("/fork#freedom", { waitUntil: "domcontentloaded" });
  const story = page.getByRole("dialog");
  const click = (name: string) => story.getByRole("button", { name, exact: true }).click();
  const next = () => click("Дальше →");
  await next();
  await click("Создать что-то своё");
  await next();
  await click("Кого-то близкого");
  await next();
  await click("Оставить как желание");
  await story.getByRole("textbox").fill("Мой черновик");
  const chapter = () => click("Глава 2 · Куда плывёт кораблик →");
  await chapter();
  await expect(story.getByText(/два бумажных кораблика/)).toBeVisible();
  await click("Назад");
  await expect(story.getByRole("textbox")).toHaveValue("Мой черновик");
  await chapter();
  await next();
  await expect(story.getByRole("button").nth(3)).toHaveText("Сложить ещё один");
  await click("Пустить его по тихой воде");
  await next();
  await click("Чьё-то тепло");
  await expect(story.getByText(/как хорошо поговорили/)).toBeVisible();
  await next();
  await click("Хочу попробовать");
  await expect(story.getByRole("textbox")).toHaveValue("Хочу чаще находить тихие минуты вместе с кем-то близким");
  expect(await story.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
});

test("boat deep link works without a previous chapter", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/fork#boat", { waitUntil: "domcontentloaded" });
  await expect(page.getByRole("dialog", { name: "Куда плывёт кораблик" })).toBeVisible();
  await expect(page.getByRole("dialog").getByRole("button", { name: "Назад" })).toBeDisabled();
});

test("map keeps only opted-in marks, lets guests reconsider and forget", async ({page})=>{
  await page.setViewportSize({width:375,height:812});
  await page.goto("/fork#map",{waitUntil:"domcontentloaded"});
  const map = page.getByRole("dialog",{name:"Карта себя"});
  const click = (name:string)=>map.getByRole("button",{name,exact:true}).click();
  const saved = ()=>page.evaluate(()=>localStorage.getItem("oa.map.v1.guest"));
  await click("Не могу тратить деньги →");
  await map.getByRole("button",{name:/Снять кино/}).click();
  await click("Да, хочу продолжить");
  await expect(map.getByText("Алина · догадка")).toBeVisible();
  expect(await saved()).toBeNull();
  await click("Запомнить мои отметки здесь");
  expect(JSON.parse((await saved())!)).toEqual({create:"more"});
  await click("Закрыть карту");
  await page.getByRole("button",{name:"Карта себя",exact:true}).click();
  await map.getByRole("button",{name:/Снять кино/}).click();
  await click("Изменить ответ");
  await click("Не моё");
  expect(JSON.parse((await saved())!)).toEqual({create:"pass"});
  await click("Стереть отметки с устройства");
  await click("Удалить");
  expect(await saved()).toBeNull();
  expect(await map.evaluate(el=>el.scrollWidth<=el.clientWidth)).toBe(true);
  await click("Карта себя");
});

test("map opens over the story and returns to the same ending",async({page})=>{
  await page.setViewportSize({width:390,height:844});
  await page.goto("/fork#boat",{waitUntil:"domcontentloaded"});
  const story=page.getByRole("dialog",{name:"Куда плывёт кораблик"});
  const click=(name:string)=>story.getByRole("button",{name,exact:true}).click();
  for(const name of ["Дальше →","Сложить ещё один","Дальше →","Время для себя","Дальше →","Пока не знаю","Что ещё мне доступно?"])await click(name);
  await page.getByRole("button",{name:"Закрыть карту"}).click();
  await expect(story.getByText(/Пусть кораблик/)).toBeVisible();
});
