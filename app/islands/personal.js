import * as T from "three";
import { worldRadius, slots } from "./sea.js";
import { t } from "./lang.js";

// One marker per shore. A crowded shore shares a marker, never a detail ID.
export function arrange(points) {
  const buckets = new Map(),
    counts = new Map();
  for (const point of points) {
    const n = point.level;
    const count = counts.get(n) ?? 0;
    counts.set(n, count + 1);
    const capacity = slots(n) || (n === 0 ? 4 : 8);
    const slot = count % capacity;
    const key = n + "-" + slot;
    if (!buckets.has(key))
      buckets.set(key, { level: n, slot, capacity, items: [] });
    buckets.get(key).items.push(point);
  }
  return [...buckets.values()];
}

export function personalMap(root, profile, islands, level, focus, reset) {
  const $ = (selector) => root.querySelector(selector);
  const range = $(".range");
  range.replaceChildren();
  const choices = new Map();
  let current = null;
  // A wish grows with the person's own steps toward it: ♥ seed, then sprout, bud, bloom.
  const symbol = (p) =>
    p.kind !== "wish"
      ? "⚑"
      : p.bloom >= 1
        ? "🌸"
        : p.bloom >= 0.5
          ? "🌷"
          : p.bloom > 0
            ? "🌱"
            : "♥";
  const groups = arrange(profile.points);
  const controls = [];
  for (const kind of ["wish", "task"]) {
    const items = profile.points.filter((p) => p.kind === kind);
    const select = document.createElement("select");
    const label = kind === "wish" ? t("♥ Желания", "♥ Wishes") : t("⚑ Задания", "⚑ Quests");
    select.setAttribute("aria-label", label);
    select.add(new Option(label + " · " + items.length, ""));
    select.disabled = !items.length;
    for (const [index, item] of items.entries()) {
      select.add(
        new Option(
          (item.done ? "✓ " : item.active ? "▶ " : "") +
            item.level +
            " · " +
            item.title,
          String(index),
        ),
      );
    }
    select.onchange = () => {
      const p = items[Number(select.value)];
      if (select.value === "") return reset();
      show(p);
    };
    range.append(select);
    controls.push({ select, items });
  }
  function show(point) {
    current = point;
    const { island, position } = choices.get(point);
    focus(island, position);
  }
  const markers = groups.map((group) => {
    const island =
      group.level < 3
        ? islands[0]
        : islands.find((x) => x.level === group.level && x.slot === group.slot);
    const position = island.group.position.clone();
    if (group.level < 3) {
      const a =
        (group.slot * 2 * Math.PI) / group.capacity + group.level * 0.43;
      const r = worldRadius([0.38, 0.8, 1.8][group.level]);
      position.set(Math.sin(a) * r, 1, Math.cos(a) * r);
    } else position.y += island.size * 0.75;
    const pin = document.createElement("button");
    pin.className = "pin goal-pin";
    pin.append(document.createElement("span"));
    pin.onclick = () =>
      show(
        group.items[(group.items.indexOf(current) + 1) % group.items.length],
      );
    $(".markers").append(pin);
    const entry = { ...group, island, position, pin };
    group.items.forEach((p) => choices.set(p, entry));
    return entry;
  });
  const projected = new T.Vector3();
  let priority = markers;
  return {
    clear() {
      current = null;
    },
    render(selected) {
      const info = $(".info"),
        next = $(".next");
      const p = current;
      for (const { select, items } of controls)
        select.selectedIndex = items.indexOf(p) + 1;
      priority = current
        ? [
            choices.get(current),
            ...markers.filter((m) => m !== choices.get(current)),
          ]
        : markers;
      for (const m of markers) {
        const chosen = m.items.includes(p);
        const first = chosen ? p : m.items[0];
        m.pin.className =
          "pin goal-pin " +
          first.kind +
          (m.level > level ? " ahead" : "") +
          (chosen ? " chosen" : "");
        m.pin.firstChild.textContent =
          (first.done ? "✓" : symbol(first)) +
          (m.items.length > 1 ? "+" + (m.items.length - 1) : "");
        m.pin.setAttribute("aria-label", first.title + t(" · уровень ", " · level ") + m.level);
      }
      info.replaceChildren();
      const label = document.createElement("small"),
        title = document.createElement("h2"),
        hint = document.createElement("p");
      label.textContent = t("Core · уровень ", "Core · level ") + level;
      title.textContent = selected
        ? selected.level
          ? t("Остров · уровень ", "Island · level ") + selected.level
          : t("Дом", "Home")
        : t("Мои острова", "My islands");
      hint.textContent =
        t("Чем дальше от Ядра, тем выше уровень. Выбери точку или найди цель в списке.", "The farther from the Core, the higher the level. Pick a point or find a goal in the list.");
      next.textContent = selected ? t("К обзору", "Overview") : t("Показать все точки", "Show all points");
      next.onclick = selected ? reset : () => focus(null, null);
      if (p) {
        label.textContent =
          (p.kind === "wish" ? t("Желание", "Wish") : t("Задание", "Quest")) + t(" · уровень ", " · level ") + p.level;
        title.textContent = p.title;
        hint.textContent = p.done
          ? p.kind === "wish"
            ? t("Исполнено", "Fulfilled")
            : t("Выполнено", "Done")
          : p.active
            ? t("Активное задание", "Active quest")
            : p.level > level
              ? t("За границей света. Твой уровень Core — ", "Beyond the light. Your Core level is ") + level + "."
              : p.restricted
                ? t("Проверь условия задания в карточке.", "Check the quest conditions in its card.")
                : t("В радиусе твоего Ядра", "Within your Core's radius");
        next.textContent =
          p.kind === "wish" ? t("Открыть желание", "Open wish") : t("Открыть задание", "Open quest");
        next.onclick = () => profile.open(p);
      } else if (selected)
        hint.textContent =
          selected.level > level
            ? t("Свет достигнет берега на уровне ", "The light reaches this shore at level ") + selected.level + "."
            : t("Коснись цветка, гриба или местного жителя.", "Tap a flower, a mushroom or a local.");
      else if (!markers.length) {
        hint.textContent = t("Здесь появятся твои желания и задания.", "Your wishes and quests will appear here.");
        next.textContent = t("К дому", "Go home");
        next.onclick = () => focus(islands[0]);
      }
      info.append(label, title, hint);
      if (selected) {
        const close = document.createElement("button");
        close.className = "dismiss";
        close.textContent = "×";
        close.setAttribute("aria-label", t("Закрыть", "Close"));
        close.onclick = reset;
        info.append(close);
      }
      const event = $(".event");
      const count = p ? choices.get(p).items.length : 0;
      event.hidden = count < 2;
      if (count > 1)
        event.textContent =
          t("На точке ", "") + count + t(" · коснись ещё раз для переключения", " here · tap again to switch");
    },
    draw(camera, width, height, limit) {
      const used = [];
      for (const m of priority) {
        projected.copy(m.position).project(camera);
        const x = ((1 + projected.x) * width) / 2,
          y = ((1 - projected.y) * height) / 2;
        const hide =
          Math.abs(projected.z) > 1 ||
          x < 18 ||
          x > width - 18 ||
          y < 68 ||
          y > limit - 16 ||
          used.some((pos) => Math.hypot(pos.x - x, pos.y - y) < 42);
        m.pin.style.display = hide ? "none" : "grid";
        if (!hide) {
          used.push({ x, y });
          m.pin.style.transform =
            "translate3d(" +
            Math.round(x - 21) +
            "px," +
            Math.round(y - 21) +
            "px,0)";
        }
      }
    },
  };
}
