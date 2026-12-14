// Offline fictional accounts. Money in cents, including fractional cents for Core accrual.
import { calculateDailyIncome } from "../lib/coreCalculator.ts";
import { levelForCore } from "../lib/wishPrice.ts";
import { pathToFileURL } from "node:url";
import { readFileSync } from "node:fs";

export const offers = {
  mark: { wish: "Снова ездить на работу", service: "Ремонт", price: 1200, capacity: 3, invest: 40 },
  alina: { wish: "Показать товары магазина", service: "Съёмка", price: 2000, capacity: 2, invest: 20 },
};
export const rewards = {
  1: 400,
  2: 200,
  3: 90,
  4: 10,
  5: 80,
  7: 100,
  8: 50,
  10: 100,
  11: 300,
  13: 100,
  14: 200,
  17: 100,
  20: 100,
};
export const defaults = {
  days: 365,
  wishes: 20,
  consent: 50,
  ready: 40,
  match: 50,
  completion: 80,
  budget: 2500,
  coreReinvest: 100,
  referral: true,
  peer: true,
  invest: true,
  seed: 42,
};

export function simulate(options = {}) {
  const cfg = { ...defaults, ...options };
  for (const [k, v] of Object.entries(cfg)) {
    const max = { days: 365, wishes: 500, budget: 1000000, seed: 2147483647 }[k] ?? 100;
    if (
      !Object.hasOwn(defaults, k) ||
      typeof v !== typeof defaults[k] ||
      (typeof v === "number" && (!Number.isInteger(v) || v < (k === "days" ? 1 : 0) || v > max))
    )
      throw new RangeError(k);
  }
  // Same potential customers across scenarios, even when a previous order fails.
  let seed = cfg.seed;
  function random() {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  }
  const chance = (percent) => random() < percent / 100;
  const names = Object.keys(offers);
  const accounts = Object.fromEntries(
    names.map((name) => [
      name,
      {
        core: 0,
        wallet: 0,
        rewards: 0,
        interest: 0,
        invested: 0,
        sales: 0,
        orders: 0,
        purchases: 0,
        customerSales: 0,
        peerSales: 0,
        withdrawn: 0,
        walletRewards: 0,
        wishes: 0,
        shared: 0,
        ready: 0,
        funded: 0,
        matched: 0,
        accepted: 0,
        completed: 0,
      },
    ]),
  );
  const timeline = [],
    events = [];
  let day = 1;
  function deal(id, seller, price, buyer = null) {
    const s = accounts[seller],
      b = accounts[buyer];
    if (b && b.wallet < price) {
      events.push({ day, id, buyer, seller, price, status: "insufficient" });
      return;
    }
    if (b) {
      b.wallet -= price;
      b.purchases += price;
      s.peerSales += price;
    } else s.customerSales += price;
    s.wallet += price;
    s.sales += price;
    s.orders++;
    events.push({ day, id, buyer, seller, price, status: "completed", service: offers[seller].service });
    if (day > 22 && cfg.invest) {
      const transfer = Math.floor((price * offers[seller].invest) / 100);
      s.wallet -= transfer;
      s.core += transfer;
      s.invested += transfer;
    }
  }
  for (; day <= cfg.days; day++) {
    for (const name of names) {
      const a = accounts[name],
        offer = offers[name];
      // The season journal excludes daily income. Preserve it as a separate baseline.
      if (day > 22) {
        const income = calculateDailyIncome(a.core / 100, cfg.coreReinvest);
        a.core += income.toCore * 100;
        a.wallet += income.toWallet * 100;
        a.interest += income.gross * 100;
      }
      const reward = rewards[day] ?? 0;
      a.core += reward;
      a.rewards += reward;
      if (day === 11 || day === 18) {
        const bonus = day === 11 ? 100 : 50;
        a.wallet += bonus;
        a.walletRewards += bonus;
      }
      if (day === 17) deal("episode17-" + name, name, offer.price);
      if (day === 18) {
        const amount = name === "mark" ? 1000 : 1500;
        a.withdrawn += amount;
        a.wallet -= amount;
      }
      if (day > 22 && (day - 23) % 7 === 0) {
        // Each candidate is a distinct fictional buyer with a single weekly request.
        let accepted = 0;
        for (let i = 0; i < cfg.wishes; i++) {
          const shared = chance(cfg.consent),
            ready = chance(cfg.ready);
          const budget = Math.floor((cfg.budget + 1) * random());
          const match = chance(cfg.match),
            done = chance(cfg.completion);
          a.wishes++;
          if (!shared) continue;
          a.shared++;
          if (!ready) continue;
          a.ready++;
          if (budget < offer.price) continue;
          a.funded++;
          if (!match || !cfg.referral) continue;
          a.matched++;
          if (accepted >= offer.capacity) continue;
          accepted++;
          a.accepted++;
          if (!done) continue;
          a.completed++;
          deal(day + "-" + name + "-" + i, name, offer.price);
        }
      }
    }
    if (cfg.peer && day === 28) deal("garage-photo", "alina", 2000, "mark");
    if (cfg.peer && day === 60) deal("bike-repair", "mark", 1200, "alina");
    timeline.push({
      day,
      ...Object.fromEntries(names.map((n) => [n, { ...accounts[n], level: levelForCore(accounts[n].core / 100) }])),
    });
  }
  return { cfg, offers, timeline, events };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const result = simulate(process.argv[2] ? JSON.parse(readFileSync(process.argv[2], "utf8")) : {});
  console.log(JSON.stringify(result, null, 2));
}
