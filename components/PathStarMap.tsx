"use client";

import { Compass, Maximize2, Minimize2, Minus, Plus, Sparkles } from "lucide-react";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { HERO_STEP_KEY } from "@/lib/dailyFind";
import { useHistoryLayer } from "@/lib/historyLayer";
import { panBy, project, rotateAt, startCamera, zoomAt, hitStar, type Camera, type Star, type StarKind, type StarMap } from "@/lib/starMap";
import { WALLET_AIM_MIN } from "@/lib/pathTrail";

// The «Путь» star map: drag to move, pinch to zoom, turn with two fingers (wheel / shift+wheel on a computer), tap a
// star to open it. Drawn on a canvas, always as a night sky; still frame when the person prefers reduced motion.

const COLOR: Record<StarKind, string> = {
  level: "#ffdb80",
  goal: "#ffd66b",
  task: "#7cc4ff",
  call: "#ff8a5c",
  mission: "#ff8a5c",
  sealed: "#c79bff",
  chest: "#ffc94d",
  wish: "#ff8fc8",
  caught: "#7ef0d0",
  own: "#a8f07e",
  note: "#ffe08a",
  find: "#ffd23f",
  fog: "#8a93b8"
};
const CLUSTER_COLOR: Record<string, string> = { path: "#7cc4ff", calls: "#ff8a5c", wishes: "#ff8fc8", caught: "#7ef0d0", own: "#a8f07e", notes: "#ffe08a" };

type Props = {
  map: StarMap;
  labels: Record<string, string>;
  ui: { zoomIn: string; zoomOut: string; reset: string; expand: string; collapse: string; explored: (visited: number, total: number) => string };
  /** The person's character (from the mini path); it stands on the current step and walks to a tapped star. */
  hero?: ReactNode;
  onSelect: (star: Star) => void;
};

const VISITED_KEY = "oa.starMap.visited";
const WALK_MS = 650;

function readVisited(): Set<string> {
  try {
    const raw = window.localStorage.getItem(VISITED_KEY);
    return new Set(raw ? (JSON.parse(raw) as string[]) : []);
  } catch {
    return new Set();
  }
}

/** Stars that count for exploration: everything lit, not the fog and not the goal. */
const explorable = (star: Star) => star.kind !== "level" && star.kind !== "fog" && star.kind !== "goal" && star.kind !== "find";

export default function PathStarMap({ map, labels, ui, hero, onSelect }: Props) {
  const boxRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [size, setSize] = useState({ width: 0, height: 0 });
  const [expanded, setExpanded] = useState(false);
  // Full screen is a layer: the system Back (or Escape) closes it.
  const closeExpanded = useHistoryLayer(expanded, () => setExpanded(false));
  useEffect(() => {
    if (!expanded) return;
    const onKey = (event: KeyboardEvent) => { if (event.key === "Escape") closeExpanded(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [expanded, closeExpanded]);
  const cameraRef = useRef<Camera | null>(null);
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const gesture = useRef<{ moved: boolean; startX: number; startY: number; distance: number; angle: number } | null>(null);
  const drawRef = useRef<() => void>(() => undefined);
  const backgroundRef = useRef<Array<{ x: number; y: number; r: number; a: number }>>([]);

  useEffect(() => {
    const box = boxRef.current;
    if (!box) return;
    const measure = () => setSize({ width: Math.round(box.clientWidth), height: Math.round(box.clientHeight) });
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(box);
    return () => observer.disconnect();
  }, []);

  // The view starts over only on the first load, on full screen and back, or until the person has moved the map.
  // Data refreshes and small height changes (the phone's address bar) keep the zoom the person chose.
  // Constellations arriving later (calls, posts, notes) never move the view; only a changed trail may, and only while
  // the person has not moved the map themselves.
  const touchedRef = useRef(false);
  const lastSizeRef = useRef({ width: 0, height: 0 });
  const trailKeyRef = useRef("");
  const trailKey = map.stars.filter((star) => (star.cluster === "path" && star.kind !== "chest" && star.kind !== "find") || star.kind === "goal").map((star) => `${star.id}:${star.state}`).join("|");
  useEffect(() => {
    if (!size.width) return;
    const last = lastSizeRef.current;
    const bigResize = !last.width || Math.abs(size.width - last.width) / last.width > 0.2 || Math.abs(size.height - last.height) / last.height > 0.2;
    lastSizeRef.current = size;
    const trailChanged = trailKeyRef.current !== trailKey;
    trailKeyRef.current = trailKey;
    if (!cameraRef.current || bigResize || (trailChanged && !touchedRef.current)) {
      cameraRef.current = startCamera(map, size.width, size.height);
      if (bigResize) touchedRef.current = false;
    }
    backgroundRef.current = Array.from({ length: Math.round((size.width * size.height) / 2600) }, (_, index) => ({
      x: ((index * 7919) % 1000) / 1000 * size.width,
      y: ((index * 104729) % 1000) / 1000 * size.height,
      r: index % 9 === 0 ? 1.3 : 0.7,
      a: 0.25 + ((index * 31) % 50) / 100
    }));
    drawRef.current();
    // map is read for the first view only; trailKey decides when the view may start over.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [trailKey, size.width, size.height]);

  const imagesRef = useRef(new Map<string, HTMLImageElement | null>());
  const imageFor = (url: string): HTMLImageElement | null => {
    const cached = imagesRef.current.get(url);
    if (cached !== undefined) return cached && cached.complete && cached.naturalWidth ? cached : null;
    const image = new window.Image();
    image.decoding = "async";
    image.onload = () => drawRef.current();
    image.onerror = () => imagesRef.current.set(url, null);
    image.src = url;
    imagesRef.current.set(url, image);
    return null;
  };

  // Exploration: stars the person has visited (tapped) stay on the device; the rest twinkle as new.
  const [visited, setVisited] = useState<Set<string>>(() => new Set());
  useEffect(() => { setVisited(readVisited()); }, []);
  const visitedRef = useRef(visited);
  visitedRef.current = visited;
  const explorableStars = map.stars.filter(explorable);
  const visitedCount = explorableStars.filter((star) => visited.has(star.id)).length;

  // The hero stands on the current step (or the goal) and moves only when a quest is done.
  const heroRef = useRef<HTMLDivElement>(null);
  const homeStar = map.stars.find((star) => star.state === "current" && star.kind === "task") ?? map.stars[0];
  const heroAt = useRef<{ x: number; y: number } | null>(null);
  const walkRef = useRef<{ from: { x: number; y: number }; to: Star; start: number } | null>(null);
  const burstRef = useRef<{ x: number; y: number; start: number; color: string } | null>(null);
  const reducedMotion = useRef(false);
  useEffect(() => { reducedMotion.current = window.matchMedia("(prefers-reduced-motion: reduce)").matches; }, []);
  useEffect(() => { if (!walkRef.current) heroAt.current = { x: homeStar.x, y: homeStar.y }; }, [homeStar.x, homeStar.y]);

  // A quest done since the last visit: the hero walks from the old step to the new one by itself, and the fog there
  // clears with a burst. The step the hero stood on is kept on the device.
  useEffect(() => {
    if (homeStar.kind !== "task" || !size.width) return;
    let previous: string | null = null;
    try { previous = window.localStorage.getItem(HERO_STEP_KEY); window.localStorage.setItem(HERO_STEP_KEY, homeStar.id); } catch { /* storage off */ }
    const from = previous && previous !== homeStar.id ? map.stars.find((star) => star.id === previous && star.cluster === "path") : null;
    if (!from || reducedMotion.current) return;
    heroAt.current = { x: from.x, y: from.y };
    // Not cancelled when the map is rebuilt (data arriving): the step is already saved, the walk must still happen.
    const to = homeStar;
    window.setTimeout(() => { walkRef.current = { from: { x: from.x, y: from.y }, to, start: performance.now() }; }, 500);
  }, [homeStar, map.stars, size.width]);

  // A tap only opens the star: the hero does not move. It walks only when a quest is done (above), so its place on the
  // map always means real progress.
  const openStar = useCallback((star: Star) => {
    burstRef.current = { x: star.x, y: star.y, start: performance.now(), color: COLOR[star.kind] };
    if (explorable(star) && !visitedRef.current.has(star.id)) {
      const next = new Set(visitedRef.current);
      next.add(star.id);
      setVisited(next);
      try { window.localStorage.setItem(VISITED_KEY, JSON.stringify([...next].slice(-400))); } catch { /* storage off */ }
    }
    drawRef.current();
    onSelect(star);
  }, [onSelect]);

  const draw = useCallback((time = 0) => {
    const canvas = canvasRef.current;
    const camera = cameraRef.current;
    if (!canvas || !camera || !size.width) return;
    const ratio = Math.min(2, window.devicePixelRatio || 1);
    // Both sides: full screen changes the height alone, and a stale height left the lower half blank.
    if (canvas.width !== size.width * ratio || canvas.height !== size.height * ratio) { canvas.width = size.width * ratio; canvas.height = size.height * ratio; }
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    const { width, height } = size;

    // The walk after a done quest: the hero moves along a straight line and the view drifts after it.
    const walk = walkRef.current;
    let heroWorld = heroAt.current ?? { x: homeStar.x, y: homeStar.y };
    if (walk) {
      const t = Math.min(1, (performance.now() - walk.start) / WALK_MS);
      const ease = t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2;
      heroWorld = { x: walk.from.x + (walk.to.x - walk.from.x) * ease, y: walk.from.y + (walk.to.y - walk.from.y) * ease };
      const spot = project(camera, width, height, heroWorld);
      const margin = Math.min(width, height) * 0.22;
      if (spot.x < margin || spot.x > width - margin || spot.y < margin || spot.y > height - margin) {
        cameraRef.current = panBy(camera, (width / 2 - spot.x) * 0.08, (height / 2 - spot.y) * 0.08);
      }
      if (t >= 1) {
        walkRef.current = null;
        heroAt.current = { x: walk.to.x, y: walk.to.y };
        burstRef.current = { x: walk.to.x, y: walk.to.y, start: performance.now(), color: COLOR[walk.to.kind] };
      }
    }

    const sky = ctx.createLinearGradient(0, 0, 0, height);
    sky.addColorStop(0, "#070a1c");
    sky.addColorStop(1, "#120a24");
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, width, height);
    for (const dot of backgroundRef.current) {
      ctx.globalAlpha = dot.a * (0.75 + 0.25 * Math.sin(time / 900 + dot.x));
      ctx.fillStyle = "#fff";
      ctx.beginPath();
      ctx.arc(dot.x, dot.y, dot.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    // Nebula glow behind each constellation.
    for (const cluster of map.clusters) {
      const spot = project(camera, width, height, cluster);
      const radius = (cluster.empty ? 70 : 140) * camera.zoom;
      const glow = ctx.createRadialGradient(spot.x, spot.y, 0, spot.x, spot.y, radius);
      glow.addColorStop(0, `${CLUSTER_COLOR[cluster.id]}${cluster.empty ? "14" : "2e"}`);
      glow.addColorStop(1, "transparent");
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(spot.x, spot.y, radius, 0, Math.PI * 2);
      ctx.fill();
    }

    const byId = new Map(map.stars.map((star) => [star.id, star]));
    ctx.lineCap = "round";
    for (const link of map.links) {
      const a = byId.get(link.a);
      const b = byId.get(link.b);
      if (!a || !b) continue;
      const pa = project(camera, width, height, a);
      const pb = project(camera, width, height, b);
      ctx.strokeStyle = link.bright ? `${COLOR[b.kind === "fog" ? a.kind : b.kind]}aa` : "rgba(160,170,210,0.28)";
      ctx.lineWidth = link.bright ? 1.6 : 1;
      ctx.setLineDash(link.bright ? [] : [3, 6]);
      ctx.beginPath();
      ctx.moveTo(pa.x, pa.y);
      ctx.lineTo(pb.x, pb.y);
      ctx.stroke();
    }
    ctx.setLineDash([]);

    // Footprints of the walk in progress.
    if (walk) {
      const a = project(camera, width, height, walk.from);
      const b = project(camera, width, height, heroWorld);
      ctx.strokeStyle = "rgba(255,255,255,0.55)";
      ctx.lineWidth = 2;
      ctx.setLineDash([2, 7]);
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    for (const star of map.stars) {
      const spot = project(camera, width, height, star);
      if (spot.x < -40 || spot.y < -40 || spot.x > width + 40 || spot.y > height + 40) continue;
      if (star.kind === "level") {
        const current = star.state === "current";
        const tint = current ? "#ffda84" : star.state === "done" ? "#84ebce" : "#b8c5ed";
        const r = Math.max(8, Math.min(20, 23 * camera.zoom)) + (current ? 2 : 0);
        ctx.save();
        ctx.beginPath();
        ctx.arc(spot.x, spot.y, r, 0, Math.PI * 2);
        ctx.fillStyle = current ? tint : "#101832";
        ctx.strokeStyle = tint;
        ctx.lineWidth = current ? 2 : 1.25;
        ctx.shadowColor = tint;
        ctx.shadowBlur = current ? 14 : 4;
        if (star.state === "ahead") ctx.setLineDash([3, 3]);
        ctx.fill();
        ctx.stroke();
        ctx.shadowBlur = 0;
        ctx.fillStyle = current ? "#372100" : tint;
        ctx.font = `bold ${Math.min(15, r + 1)}px system-ui`;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(star.ref, spot.x, spot.y);
        ctx.restore();
        continue;
      }
      const color = COLOR[star.kind];
      const pulse = star.state === "current" || (star.kind === "find" && star.state === "open") ? 1 + 0.18 * Math.sin(time / 400) : 1;
      const radius = Math.max(2.5, star.r * Math.min(1.6, Math.max(0.6, camera.zoom))) * pulse;
      const halo = ctx.createRadialGradient(spot.x, spot.y, 0, spot.x, spot.y, radius * 3.2);
      halo.addColorStop(0, `${color}${star.kind === "fog" ? "33" : "88"}`);
      halo.addColorStop(1, "transparent");
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(spot.x, spot.y, radius * 3.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = star.kind === "fog" ? "rgba(138,147,184,0.55)" : star.state === "done" ? `${color}cc` : "#fff";
      ctx.beginPath();
      ctx.arc(spot.x, spot.y, radius, 0, Math.PI * 2);
      ctx.fill();
      if (star.kind !== "fog") {
        ctx.strokeStyle = color;
        ctx.lineWidth = star.state === "current" || star.kind === "goal" ? 3 : 1.5;
        ctx.stroke();
      }
      // A picture (quest, wish, post) fills the star once it is big enough to read.
      const picture = star.image && radius * 2 >= 18 ? imageFor(star.image) : null;
      if (picture) {
        const size2 = Math.max(radius * 2.2, 20);
        ctx.save();
        ctx.beginPath();
        ctx.arc(spot.x, spot.y, size2 / 2, 0, Math.PI * 2);
        ctx.clip();
        const scale = Math.max(size2 / picture.naturalWidth, size2 / picture.naturalHeight);
        ctx.drawImage(picture, spot.x - (picture.naturalWidth * scale) / 2, spot.y - (picture.naturalHeight * scale) / 2, picture.naturalWidth * scale, picture.naturalHeight * scale);
        ctx.restore();
        ctx.strokeStyle = color;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(spot.x, spot.y, size2 / 2, 0, Math.PI * 2);
        ctx.stroke();
      }
      // Not visited yet: a slow sparkle ring invites a look.
      if (explorable(star) && !visitedRef.current.has(star.id)) {
        const phase = (((time / 1400 + (star.x + star.y) / 97) % 1) + 1) % 1;
        ctx.strokeStyle = `rgba(255,255,255,${0.5 * (1 - phase)})`;
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.arc(spot.x, spot.y, radius + 3 + phase * 9, 0, Math.PI * 2);
        ctx.stroke();
      }
      if (star.kind === "fog" || star.kind === "sealed" || (star.kind === "find" && star.state !== "done")) {
        ctx.fillStyle = "#0b0f24";
        ctx.font = `700 ${Math.round(radius * 1.2)}px system-ui, sans-serif`;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(star.kind === "find" && star.state === "open" ? "✦" : "?", spot.x, spot.y + 0.5);
      }
      // A Wallet reward ahead is seen from afar: a gold coin on the star, so the next real-money step is a visible aim.
      if ((star.wallet ?? 0) >= WALLET_AIM_MIN && star.state !== "done") {
        const coin = Math.max(6, radius * 0.75);
        const cx = spot.x + radius * 0.85;
        const cy = spot.y - radius * 0.85;
        ctx.fillStyle = "#f5c542";
        ctx.beginPath();
        ctx.arc(cx, cy, coin, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = "#0b0f24";
        ctx.lineWidth = 1;
        ctx.stroke();
        ctx.fillStyle = "#0b0f24";
        ctx.font = `800 ${Math.round(coin * 1.3)}px system-ui, sans-serif`;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText("$", cx, cy + 0.5);
      }
      // Titles: the goal and the current step always, the rest once zoomed in.
      const showTitle = star.kind === "goal" || star.state === "current" || camera.zoom >= 1.4;
      const title = star.title || (star.kind === "fog" ? labels[`fog.${star.ref}`] ?? "" : "");
      if (showTitle && title) {
        ctx.font = `${star.kind === "goal" ? 700 : 600} ${star.kind === "goal" ? 14 : 12}px system-ui, sans-serif`;
        ctx.textAlign = "center";
        ctx.textBaseline = "top";
        ctx.fillStyle = star.kind === "fog" ? "rgba(200,206,235,0.75)" : "rgba(255,255,255,0.92)";
        // At most two short lines, so a long title never runs into a constellation name.
        // The goal's title sits above it: the trail comes in from below.
        const lines = wrapTitle(title, star.kind === "goal" ? 20 : 22);
        const lineHeight = star.kind === "goal" ? 17 : 15;
        const firstY = star.kind === "goal" ? spot.y - radius - 8 - lines.length * lineHeight : spot.y + radius + 6;
        lines.forEach((line, index) => ctx.fillText(line, spot.x, firstY + index * lineHeight));
      }
    }

    // A small burst where the hero arrived or a star opened.
    const burst = burstRef.current;
    if (burst) {
      const t = (performance.now() - burst.start) / 700;
      if (t >= 1) burstRef.current = null;
      else {
        const spot = project(camera, width, height, burst);
        for (let ray = 0; ray < 10; ray += 1) {
          const angle = (ray / 10) * Math.PI * 2;
          const distance = 8 + t * 34;
          ctx.fillStyle = `${burst.color}${Math.round((1 - t) * 255).toString(16).padStart(2, "0")}`;
          ctx.beginPath();
          ctx.arc(spot.x + Math.cos(angle) * distance, spot.y + Math.sin(angle) * distance, 2.2 * (1 - t) + 0.6, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }

    // The hero is an HTML element over the canvas, so it can be the person's own SVG character.
    if (heroRef.current) {
      const spot = project(cameraRef.current ?? camera, width, height, heroWorld);
      const bob = walk ? Math.sin(time / 60) * 2 : 0;
      heroRef.current.style.transform = `translate(${Math.round(spot.x)}px, ${Math.round(spot.y + bob)}px) translate(-50%, -100%)`;
    }

    // Constellation names.
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.font = "800 11px system-ui, sans-serif";
    for (const cluster of map.clusters) {
      const label = labels[`cluster.${cluster.id}`];
      if (!label) continue;
      const spot = project(camera, width, height, cluster.id === "path" ? cluster : { x: cluster.x, y: cluster.y - 34 - (cluster.empty ? 0 : 40) });
      ctx.fillStyle = `${CLUSTER_COLOR[cluster.id]}dd`;
      ctx.fillText(label.toUpperCase(), spot.x, spot.y);
    }
  }, [homeStar.x, homeStar.y, labels, map, size]);

  useEffect(() => {
    drawRef.current = () => draw(performance.now());
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) { draw(0); return; }
    let frame = 0;
    const loop = (time: number) => { draw(time); frame = requestAnimationFrame(loop); };
    frame = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(frame);
  }, [draw]);

  const local = (event: { clientX: number; clientY: number }) => {
    const rect = canvasRef.current!.getBoundingClientRect();
    return { x: event.clientX - rect.left, y: event.clientY - rect.top };
  };

  const tapStar = useRef<ReturnType<typeof hitStar>>(null);
  function onClick() {
    const star = tapStar.current;
    tapStar.current = null;
    if (star) openStar(star);
  }

  function onPointerDown(event: React.PointerEvent<HTMLCanvasElement>) {
    tapStar.current = null;
    event.currentTarget.setPointerCapture(event.pointerId);
    const point = local(event);
    pointers.current.set(event.pointerId, point);
    const list = [...pointers.current.values()];
    if (list.length === 1) gesture.current = { moved: false, startX: point.x, startY: point.y, distance: 0, angle: 0 };
    if (list.length === 2 && gesture.current) {
      gesture.current.moved = true;
      gesture.current.distance = Math.hypot(list[1].x - list[0].x, list[1].y - list[0].y);
      gesture.current.angle = Math.atan2(list[1].y - list[0].y, list[1].x - list[0].x);
    }
  }

  function onPointerMove(event: React.PointerEvent<HTMLCanvasElement>) {
    const previous = pointers.current.get(event.pointerId);
    const camera = cameraRef.current;
    if (!previous || !camera || !gesture.current) return;
    const point = local(event);
    pointers.current.set(event.pointerId, point);
    const list = [...pointers.current.values()];
    if (list.length === 1) {
      if (Math.hypot(point.x - gesture.current.startX, point.y - gesture.current.startY) > 6) gesture.current.moved = true;
      cameraRef.current = panBy(camera, point.x - previous.x, point.y - previous.y);
      if (gesture.current.moved) touchedRef.current = true;
    } else if (list.length >= 2) {
      const [a, b] = list;
      const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
      const distance = Math.hypot(b.x - a.x, b.y - a.y);
      const angle = Math.atan2(b.y - a.y, b.x - a.x);
      let next = camera;
      // Each finger moving half of its step moves the middle point; follow it, then zoom and turn around it.
      next = panBy(next, (point.x - previous.x) / 2, (point.y - previous.y) / 2);
      if (gesture.current.distance > 0) next = zoomAt(next, size.width, size.height, mid, distance / gesture.current.distance);
      next = rotateAt(next, size.width, size.height, mid, angle - gesture.current.angle);
      gesture.current.distance = distance;
      gesture.current.angle = angle;
      cameraRef.current = next;
      touchedRef.current = true;
    }
    drawRef.current();
  }

  function onPointerUp(event: React.PointerEvent<HTMLCanvasElement>) {
    const point = local(event);
    const wasTap = pointers.current.size === 1 && gesture.current && !gesture.current.moved;
    pointers.current.delete(event.pointerId);
    if (pointers.current.size === 0) {
      const camera = cameraRef.current;
      if (wasTap && camera) {
        const star = hitStar(map, camera, size.width, size.height, point);
        // Open the card on the click that follows, not here: on a phone that click comes after the card has
        // appeared and would land on its backdrop, closing it at once.
        tapStar.current = star ?? null;
      }
      gesture.current = null;
    } else if (gesture.current) {
      // One finger left after a pinch: keep moving with it, never read it as a tap.
      gesture.current.moved = true;
    }
  }

  function onWheel(event: React.WheelEvent<HTMLCanvasElement>) {
    const camera = cameraRef.current;
    if (!camera) return;
    const at = local(event);
    cameraRef.current = event.shiftKey
      ? rotateAt(camera, size.width, size.height, at, event.deltaY / 400)
      : zoomAt(camera, size.width, size.height, at, Math.exp(-event.deltaY / 400));
    touchedRef.current = true;
    drawRef.current();
  }

  // The page must not scroll while the wheel zooms the map.
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const stop = (event: WheelEvent) => event.preventDefault();
    canvas.addEventListener("wheel", stop, { passive: false });
    return () => canvas.removeEventListener("wheel", stop);
  }, []);

  const step = (factor: number) => {
    const camera = cameraRef.current;
    if (!camera) return;
    cameraRef.current = zoomAt(camera, size.width, size.height, { x: size.width / 2, y: size.height / 2 }, factor);
    touchedRef.current = true;
    drawRef.current();
  };

  // Keyboard: arrows move, +/- zoom, 0 resets.
  function onKeyDown(event: React.KeyboardEvent<HTMLCanvasElement>) {
    const camera = cameraRef.current;
    if (!camera) return;
    const moves: Record<string, [number, number]> = { ArrowLeft: [40, 0], ArrowRight: [-40, 0], ArrowUp: [0, 40], ArrowDown: [0, -40] };
    if (moves[event.key]) cameraRef.current = panBy(camera, ...moves[event.key]);
    else if (event.key === "+" || event.key === "=") cameraRef.current = zoomAt(camera, size.width, size.height, { x: size.width / 2, y: size.height / 2 }, 1.25);
    else if (event.key === "-") cameraRef.current = zoomAt(camera, size.width, size.height, { x: size.width / 2, y: size.height / 2 }, 0.8);
    else if (event.key === "0") cameraRef.current = startCamera(map, size.width, size.height);
    else return;
    touchedRef.current = event.key !== "0";
    event.preventDefault();
    drawRef.current();
  }

  return (
    <div className={expanded ? "star-map expanded" : "star-map"} ref={boxRef}>
      <canvas
        ref={canvasRef}
        style={{ width: size.width, height: size.height }}
        tabIndex={0}
        role="img"
        aria-label={labels.aria}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        onClick={onClick}
        onWheel={onWheel}
        onKeyDown={onKeyDown}
      />
      {hero ? <div className="star-map-hero" ref={heroRef} aria-hidden="true">{hero}</div> : null}
      <div className="star-map-tools">
        {explorableStars.length ? <span className="star-map-explored" role="status" aria-label={ui.explored(visitedCount, explorableStars.length)} title={ui.explored(visitedCount, explorableStars.length)}><Sparkles size={12} aria-hidden="true" /> {visitedCount}/{explorableStars.length}</span> : null}
        <button type="button" aria-label={ui.zoomIn} onClick={() => step(1.3)}><Plus size={18} /></button>
        <button type="button" aria-label={ui.zoomOut} onClick={() => step(1 / 1.3)}><Minus size={18} /></button>
        <button type="button" aria-label={ui.reset} onClick={() => { cameraRef.current = startCamera(map, size.width, size.height); touchedRef.current = false; heroAt.current = { x: homeStar.x, y: homeStar.y }; walkRef.current = null; drawRef.current(); }}><Compass size={18} /></button>
        <button type="button" aria-label={expanded ? ui.collapse : ui.expand} onClick={() => (expanded ? closeExpanded() : setExpanded(true))}>{expanded ? <Minimize2 size={18} /> : <Maximize2 size={18} />}</button>
      </div>
      {/* The same stars as a list, for screen readers and keyboards. */}
      <ul className="sr-only">
        {map.stars.filter((star) => star.title || star.kind === "fog").map((star) => (
          <li key={star.id}><button type="button" onClick={() => openStar(star)}>{star.title || labels[`fog.${star.ref}`]}</button></li>
        ))}
      </ul>
    </div>
  );
}

function wrapTitle(title: string, width: number): string[] {
  const words = title.split(" ");
  const lines: string[] = [];
  let line = "";
  let used = 0;
  for (const word of words) {
    if (line && `${line} ${word}`.length > width) {
      lines.push(line);
      line = "";
      if (lines.length === 2) break;
    }
    line = line ? `${line} ${word}` : word;
    used += 1;
  }
  if (lines.length < 2 && line) lines.push(line);
  const cut = (text: string) => (text.length > width ? `${text.slice(0, width - 1)}…` : text);
  const result = lines.map(cut);
  if (used < words.length && !result[result.length - 1].endsWith("…")) result[result.length - 1] = `${result[result.length - 1].slice(0, width - 1)}…`;
  return result;
}
