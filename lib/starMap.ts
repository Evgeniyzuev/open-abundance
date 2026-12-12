// «Путь» as a star map (founder 2026-11-28, docs/PATH_EXPERIENCE.md): the main wish is the bright centre, the quest
// trail is a constellation leading to it, and the person's other things (calls, wishes, what caught them, their own
// posts, quick notes) are constellations around it. Places not opened yet are fog stars that say how to open them.
// Pure, so scripts/verify-star-map-contract.mjs runs it directly; components/PathStarMap.tsx draws it.

import type { TrailNode } from "./pathTrail";

export type StarKind = "level" | "goal" | "task" | "call" | "mission" | "sealed" | "chest" | "wish" | "caught" | "own" | "note" | "find" | "fog";
export type StarState = "done" | "current" | "open" | "ahead" | "fog";
export type ClusterId = "path" | "calls" | "wishes" | "caught" | "own" | "notes";

export type Star = {
  id: string;
  kind: StarKind;
  state: StarState;
  cluster: ClusterId | null;
  title: string;
  /** challenge id, call entry id, wish id, post id, note id, "chest" or the cluster a fog star opens. */
  ref: string;
  reward: number | null;
  x: number;
  y: number;
  /** Radius in world units before zoom. */
  r: number;
  image?: string | null;
  /** A Wallet reward on a quest: drawn as a gold coin so it is seen ahead. */
  wallet?: number | null;
};

export type StarLink = { a: string; b: string; bright: boolean };
export type Cluster = { id: ClusterId; x: number; y: number; empty: boolean };
export type StarMap = { stars: Star[]; links: StarLink[]; clusters: Cluster[]; radius: number };

export type MapItem = { id: string; title: string; done?: boolean; image?: string | null };
export type StarMapInput = {
  goal: { id: string | null; title: string; image?: string | null };
  trail: TrailNode[];
  levels?: { current: number; titles: string[] };
  wishes: MapItem[];
  caught: MapItem[];
  own: MapItem[];
  notes: MapItem[];
  /** «Звезда дня»: the daily find beside the current step. */
  find?: { state: "locked" | "ready" | "opened"; title: string } | null;
};

/** Where each constellation sits around the goal (degrees, 0 = right, 90 = down). The trail comes up from below. */
const CLUSTER_ANGLE: Record<Exclude<ClusterId, "path">, number> = { calls: 25, notes: -35, wishes: -95, caught: 205, own: 150 };
const CLUSTER_DISTANCE = 190;
const GOLDEN = Math.PI * (3 - Math.sqrt(5));

function seeded(text: string): number {
  let value = 2166136261;
  for (let index = 0; index < text.length; index += 1) {
    value ^= text.charCodeAt(index);
    value = Math.imul(value, 16777619);
  }
  return ((value >>> 0) % 10_000) / 10_000;
}

/** A small constellation around (cx, cy): golden-angle spiral with a stable per-star jitter. */
function spiral(ids: string[], cx: number, cy: number, spacing = 46): Array<{ x: number; y: number }> {
  return ids.map((id, index) => {
    if (index === 0) return { x: cx, y: cy };
    const angle = index * GOLDEN + seeded(id) * 0.6;
    const distance = spacing * Math.sqrt(index) * (0.85 + seeded(`${id}:d`) * 0.3);
    return { x: Math.round(cx + Math.cos(angle) * distance), y: Math.round(cy + Math.sin(angle) * distance) };
  });
}

/** Links each star to its nearest earlier star: a tree, which reads as a constellation. */
function constellation(stars: Star[], bright: boolean): StarLink[] {
  const links: StarLink[] = [];
  for (let index = 1; index < stars.length; index += 1) {
    let best = stars[0];
    let bestDistance = Infinity;
    for (let other = 0; other < index; other += 1) {
      const distance = Math.hypot(stars[other].x - stars[index].x, stars[other].y - stars[index].y);
      if (distance < bestDistance) { best = stars[other]; bestDistance = distance; }
    }
    links.push({ a: best.id, b: stars[index].id, bright });
  }
  return links;
}

export function buildStarMap(input: StarMapInput): StarMap {
  const stars: Star[] = [];
  const links: StarLink[] = [];
  const clusters: Cluster[] = [];
  const goal: Star = { id: "goal", kind: "goal", state: "current", cluster: null, title: input.goal.title, ref: input.goal.id ?? "", reward: null, x: 0, y: 0, r: 16, image: input.goal.image ?? null };
  stars.push(goal);

  // The trail: quests from the oldest shown done step (far below) up to the goal, gently winding.
  const path = input.trail.filter((node) => !node.side);
  const pathStars: Star[] = path.map((node, index) => {
    const t = path.length > 1 ? index / (path.length - 1) : 0;
    const y = Math.round(90 + (1 - t) * Math.max(160, path.length * 62));
    const x = Math.round(Math.sin(index * 1.3 + 0.5) * 70);
    const fog = node.state === "ahead";
    return { id: node.id, kind: fog ? "fog" : "task", state: fog ? "fog" : node.state, cluster: "path", title: node.title, ref: node.ref, reward: node.reward, wallet: node.wallet ?? null, x, y, r: node.state === "current" ? 11 : 7 };
  });
  // Milestones share the quest polyline. Their state comes only from Core, never from quest order.
  const route: Star[] = [];
  if (input.levels) {
    const { current, titles } = input.levels;
    const milestones = titles.map((title, n): Star => ({
      id: `level:${n}`, kind: "level", state: n < current ? "done" : n === current ? "current" : "ahead",
      cluster: "path", title, ref: String(n), reward: null, x: 0, y: 0, r: 14
    }));
    const done = pathStars.filter(star => star.state === "done");
    const upcoming = pathStars.filter(star => star.state !== "done");
    // Interleave recent milestones and finished steps, ending at today's level.
    for (let i = Math.max(done.length, current); i > 0; i--) {
      if (i <= current) route.push(milestones[current - i]);
      if (i <= done.length) route.push(done[done.length - i]);
    }
    route.push(milestones[current]);
    if (upcoming.length) route.push(upcoming[0]);
    if (current + 1 < milestones.length) route.push(milestones[current + 1]);
    route.push(...upcoming.slice(1), goal);
    const summit = route.length - 1;
    route.push(...milestones.slice(current + 2));
    const here = route.indexOf(milestones[current]);
    route.forEach((star, i) => {
      const offset = summit - i;
      // Beyond the wish, bend around the wishes constellation above the centre.
      star.x = offset < 0 ? 105 + Math.round(32 * Math.sin(offset)) : Math.round(70 * Math.sin(offset * 1.45));
      if (star === milestones[current]) star.x = -65;
      if (star === milestones[current + 1]) star.x = 78;
      if (star === upcoming[0]) star.x = 0;
      star.y = offset * 96 + (i <= here ? 48 : 0) - (offset < 0 ? 56 : 0);
    });
    stars.push(...milestones);
  } else {
    route.push(...pathStars, goal);
  }
  stars.push(...pathStars);
  for (let index = 1; index < route.length; index++) {
    const next = route[index];
    links.push({ a: route[index - 1].id, b: next.id, bright: next !== goal && next.state !== "fog" && next.state !== "ahead" });
  }
  clusters.push({ id: "path", x: 0, y: route.length > 1 ? route[0].y + 48 : 120, empty: route.length === 1 });

  // The chest sits beside the current quest (or the goal).
  const current = pathStars.find((star) => star.state === "current") ?? goal;
  if (input.trail.some((node) => node.kind === "chest")) {
    stars.push({ id: "chest", kind: "chest", state: "open", cluster: "path", title: input.trail.find((node) => node.kind === "chest")?.title ?? "", ref: "chest", reward: null, x: current.x + 52, y: current.y - 18, r: 9 });
    links.push({ a: current.id, b: "chest", bright: true });
  }
  if (input.find) {
    // On the other side of the current step from the chest, a little above: the next thing to look at.
    stars.push({ id: "find", kind: "find", state: input.find.state === "locked" ? "fog" : input.find.state === "opened" ? "done" : "open", cluster: "path", title: input.find.title, ref: "find", reward: null, x: current.x - 72, y: current.y - 34, r: 9 });
    links.push({ a: current.id, b: "find", bright: input.find.state !== "locked" });
  }

  const around = (id: Exclude<ClusterId, "path">, items: Array<Omit<Star, "x" | "y" | "cluster">>) => {
    const angle = (CLUSTER_ANGLE[id] * Math.PI) / 180;
    // Bigger constellations sit further out, so they never reach the trail or the goal.
    const distance = CLUSTER_DISTANCE + 46 * Math.sqrt(Math.max(1, items.length));
    const cx = Math.round(Math.cos(angle) * distance) - (input.levels && id === "wishes" ? 120 : 0);
    const cy = Math.round(Math.sin(angle) * distance);
    const list = items.length ? items : [{ id: `fog:${id}`, kind: "fog" as const, state: "fog" as const, title: "", ref: id, reward: null, r: 8 }];
    const placed = spiral(list.map((item) => item.id), cx, cy).map((spot, index) => ({ ...list[index], cluster: id, x: spot.x, y: spot.y }));
    stars.push(...placed);
    links.push(...constellation(placed, items.length > 0));
    clusters.push({ id, x: cx, y: cy, empty: items.length === 0 });
  };

  around("calls", input.trail.filter((node) => node.side && node.kind !== "chest").map((node) => ({
    id: node.id, kind: node.kind === "sealed" ? "sealed" : node.kind === "mission" ? "mission" : "call", state: node.state, title: node.title, ref: node.ref, reward: node.reward, r: node.kind === "sealed" ? 7 : 8
  })));
  around("wishes", input.wishes.filter((wish) => wish.id !== input.goal.id).slice(0, 12).map((wish) => ({
    id: `w:${wish.id}`, kind: "wish", state: wish.done ? "done" : "open", title: wish.title, ref: wish.id, reward: null, r: 8, image: wish.image ?? null
  })));
  around("caught", input.caught.slice(0, 14).map((post) => ({ id: `p:${post.id}`, kind: "caught", state: "open", title: post.title, ref: post.id, reward: null, r: 6, image: post.image ?? null })));
  around("own", input.own.slice(0, 12).map((post) => ({ id: `o:${post.id}`, kind: "own", state: "open", title: post.title, ref: post.id, reward: null, r: 7, image: post.image ?? null })));
  around("notes", input.notes.slice(0, 10).map((note) => ({ id: `n:${note.id}`, kind: "note", state: "open", title: note.title, ref: note.id, reward: null, r: 6 })));

  const radius = Math.max(...stars.map((star) => Math.hypot(star.x, star.y))) + 40;
  return { stars, links, clusters, radius };
}

export type Camera = { x: number; y: number; zoom: number; angle: number };

/** World point to screen point for a viewport `width` x `height`; the camera looks at (x, y), turned by `angle`. */
export function project(camera: Camera, width: number, height: number, point: { x: number; y: number }): { x: number; y: number } {
  const dx = point.x - camera.x;
  const dy = point.y - camera.y;
  const cos = Math.cos(camera.angle);
  const sin = Math.sin(camera.angle);
  return { x: width / 2 + (dx * cos - dy * sin) * camera.zoom, y: height / 2 + (dx * sin + dy * cos) * camera.zoom };
}

export function unproject(camera: Camera, width: number, height: number, point: { x: number; y: number }): { x: number; y: number } {
  const sx = (point.x - width / 2) / camera.zoom;
  const sy = (point.y - height / 2) / camera.zoom;
  const cos = Math.cos(-camera.angle);
  const sin = Math.sin(-camera.angle);
  return { x: camera.x + sx * cos - sy * sin, y: camera.y + sx * sin + sy * cos };
}

export const ZOOM_MIN = 0.25;
export const ZOOM_MAX = 4;
export const clampZoom = (zoom: number) => Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, zoom));

/** The star under a tap: the nearest one within `slop` screen pixels of its drawn edge, or null. */
export function hitStar(map: StarMap, camera: Camera, width: number, height: number, tap: { x: number; y: number }, slop = 18): Star | null {
  let best: Star | null = null;
  let bestDistance = Infinity;
  for (const star of map.stars) {
    const spot = project(camera, width, height, star);
    const distance = Math.hypot(spot.x - tap.x, spot.y - tap.y) - star.r * camera.zoom;
    if (distance <= slop && distance < bestDistance) { best = star; bestDistance = distance; }
  }
  return best;
}

/** The first view: the current step and the goal both on screen, upright. */
/** Screen room kept free around the stars: constellation names on the sides, the zoom buttons on the right. */
const EDGE = { side: 44, tools: 52, top: 40, bottom: 44 };

export function startCamera(map: StarMap, width: number, height: number): Camera {
  const usableWidth = Math.max(120, width - EDGE.side * 2 - EDGE.tools);
  const usableHeight = Math.max(120, height - EDGE.top - EDGE.bottom);
  const fit = (stars: Star[], extraBottom = 0) => {
    const xs = stars.map((star) => star.x);
    const ys = stars.map((star) => star.y);
    const [left, right, top, bottom] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys) + extraBottom];
    const zoom = clampZoom(Math.min(usableWidth / Math.max(1, right - left), usableHeight / Math.max(1, bottom - top)));
    // Shift the picture left by half the button column, so nothing hides under the buttons.
    return { x: (left + right) / 2 + EDGE.tools / 2 / zoom, y: (top + bottom) / 2 + (EDGE.top - EDGE.bottom) / 2 / zoom, zoom, angle: 0 };
  };
  // Every constellation's usual place counts too, so the first view already has room for ones still loading.
  const places = (Object.keys(CLUSTER_ANGLE) as Array<keyof typeof CLUSTER_ANGLE>).map((id) => {
    const angle = (CLUSTER_ANGLE[id] * Math.PI) / 180;
    const distance = CLUSTER_DISTANCE + 46;
    return { id: `place:${id}`, kind: "fog", state: "fog", cluster: null, title: "", ref: id, reward: null, x: Math.cos(angle) * distance, y: Math.sin(angle) * distance, r: 0 } as Star;
  });
  // Distant levels are reached by panning. Fitting all forty would shrink the active trail to dots.
  const level = map.stars.find(star => star.kind === "level" && star.state === "current");
  if (level) {
    const nearby = map.stars.filter(star => star.kind === "goal" || (star.cluster === "path" && star.y <= level.y + 192 && star.y >= 0));
    const camera = fit(nearby);
    const zoom = Math.min(0.85, Math.max(0.44, camera.zoom));
    return { ...camera, zoom, y: Math.max(camera.y, level.y - (height / 2 - 48) / zoom) };
  }
  const all = fit([...map.stars, ...places]);
  // The whole sky when it is not too small to read; otherwise the trail and the goal, with the nearest stars around.
  if (all.zoom >= 0.38) return all;
  const trail = map.stars.filter((star) => star.cluster === "path" || star.kind === "goal");
  const near = fit(trail, 30);
  return { ...near, zoom: clampZoom(Math.min(near.zoom, Math.max(0.5, all.zoom))) };
}

/** Zoom by `factor` keeping the world point under the screen point `at` in place. */
export function zoomAt(camera: Camera, width: number, height: number, at: { x: number; y: number }, factor: number): Camera {
  const before = unproject(camera, width, height, at);
  const next = { ...camera, zoom: clampZoom(camera.zoom * factor) };
  const after = unproject(next, width, height, at);
  return { ...next, x: next.x + before.x - after.x, y: next.y + before.y - after.y };
}

/** Move the view so the screen moves by (dx, dy) pixels. */
export function panBy(camera: Camera, dx: number, dy: number): Camera {
  const cos = Math.cos(-camera.angle);
  const sin = Math.sin(-camera.angle);
  const wx = (dx * cos - dy * sin) / camera.zoom;
  const wy = (dx * sin + dy * cos) / camera.zoom;
  return { ...camera, x: camera.x - wx, y: camera.y - wy };
}

/** Turn the view by `delta` radians around the screen point `at`. */
export function rotateAt(camera: Camera, width: number, height: number, at: { x: number; y: number }, delta: number): Camera {
  const before = unproject(camera, width, height, at);
  const next = { ...camera, angle: camera.angle + delta };
  const after = unproject(next, width, height, at);
  return { ...next, x: next.x + before.x - after.x, y: next.y + before.y - after.y };
}
