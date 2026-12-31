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
