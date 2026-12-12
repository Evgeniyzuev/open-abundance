import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { CORE_ITEMS } from "../lib/coreItems.ts";
import { SACRED_ITEMS } from "../lib/sacredItems.ts";

const read = file => readFileSync(new URL("../" + file, import.meta.url), "utf8");
const nav = read("components/AppNavigation.tsx");
const places = nav.slice(nav.indexOf("const places:"), nav.indexOf("function placeOf"));
const groups = [...places.matchAll(/\{ id: "(\w+)", titleKey: ".*?", icon: (\w+), tabs: \[([^\]]+)\]/g)];
assert.deepEqual(groups.map(m => m[1]), ["path", "trails", "nova", "stock", "community"]);
assert.equal(groups[0][2], "Route");
assert.equal(groups[1][2], "Compass");
const routes = groups.map(m => [...m[3].matchAll(/id: "([^"]+)"/g)].map(t => t[1]));
assert.equal(new Set(routes.flat()).size, routes.flat().length);
assert.ok(!routes.flat().includes("goals.map"));
assert.ok(routes[3].includes("goals.backpack"));
assert.deepEqual(routes[4], ["people.people", "people.teams", "people.profile"]);
for (const language of ["ru", "en", "ar", "hi", "zh", "es"]) {
  const messages = read("lib/messages/" + language + ".ts");
  for (const key of ["app.nav.backpack", "app.nav.results", "pack.listed", "pack.locked"]) {
    assert.equal(messages.split('"' + key + '"').length, 2, language + " " + key);
  }
}
for (const {key} of [...CORE_ITEMS, ...SACRED_ITEMS]) {
  const bytes = readFileSync(new URL("../public/items/" + key + ".webp", import.meta.url));
  assert.equal(bytes.toString("ascii", 8, 12), "WEBP", key);
}
console.log("Backpack, five navigation groups and collectible artwork OK");
