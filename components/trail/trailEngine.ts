import { buildGrove } from "./trailGrove";
import { buildBrook } from "./trailBrook";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { resolutionGovernor, worldQuality, startWorldLoop } from "@/lib/world/runtime";
import { buildBeacon, buildWayLights } from "./trailLights";
import { TRAIL_PERF_KEY, judgeWindow, lifeTier, parseTrailPerf } from "@/lib/trailPerf";
import { trackProductEvent } from "@/lib/productAnalytics";
import {
  HERO_R, clampWalk, dropSpots, freeSpot, isFreeAt, launchLanding, mulberry32, padAt, parseTrailSeen, planRoute, planTour, trailLayout, trailNews, trailSeenKey,
  type Leg, type TourStop, type TrailSeen, type TrailStep
} from "@/lib/trailScene";
import { hashSeed, lootRng, trailItem, type TrailFind, type TrailLoadout } from "@/lib/trailPack";
import { playUiSound } from "@/lib/ui/sound";
import { daylightFor, trailHour } from "@/lib/trailDaylight";
import { buildTravelerHero, loadTraveler } from "./trailTraveler";
import { createMystery } from "./trailMystery";
import { buildAmbient, buildBirds, buildButterflies, buildHero, buildNova, buildSlimes, turnTo, type HeroLoadout, type HeroRig, type Look } from "./trailActors";
import { buildDisplay, buildHat, buildHeld, buildTop, rarityColor } from "./trailItems";
import { GATE_UNLOCK_SECONDS, buildBursts, buildChests, buildGate, buildMarker, buildPads, buildStones, hitArea, pickOf, type GateOptions, type PadTag, type PickInfo } from "./trailProps";
import * as textures from "./trailTextures";
import { buildBanners, buildCamp, buildFlora, buildLights, buildNight, buildPaths, buildPond, buildSky, buildTerrain, createKit, disposeScene, mushroomGeometry, trailQuality, type FrameInfo } from "./trailWorld";

export type TrailSelection =
  | { kind: "grove" }
  | { kind: "brook" }
  | { kind: "stone"; index: number }
  | { kind: "gate" }
  | { kind: "pad"; tier: number }
  | { kind: "chest" }
  | { kind: "decor" }
  | null;

export type TrailEngineOptions = {
  host: HTMLElement;
  groveOpen?: boolean;
  brookOpen?: boolean;
  /** The stones, sorted by terrace (lib/trailLadder.ts). */
  steps: TrailStep[];
  /** Per terrace, the summit last: the platform up works because the Core has grown to the level above. */
  ready: boolean[];
  /** What the platform up of each terrace says: the level above it and how far the Core has come. */
  pads: PadTag[];
  /** Steps (terraces) of the mountain: as many as the Core level. */
  count: number;
  /** The step the person's Core stands on (0-based): the hero starts there and the tasks stand on it. */
  homeTier: number;
  /** Days with a finished task in the last two weeks: one lamp each on the home terrace (a missed day puts nothing out). */
  lamps?: { lit: number; today: boolean };
  /** The hero has seen a creature for the first time in this opening (kind from lib/trailJournal.ts); the owner decides what is new. */
  onMeet?: (id: string) => void;
  /** The person's obstacle on a little monster of the home terrace: gloomy until a real task is done, then cleared. Labels are ready text. */
  obstacle?: { label: string; beaten: boolean; fresh: boolean };
  /** The main wish (or a call to make one): the beacon with its name stands by the gate on the summit; a tap on it calls `onBeacon`. */
  wishTitle?: string;
  onBeacon?: () => void;
  /** The monsters of the tasks (lib/trailHunt.ts): hearts left per task and the tamed creature that walks with the hero. */
  hunt?: { left: Record<string, number>; companion: string | null };
  /** The task the person is on now (it stands on the home terrace), or -1. */
  current: number;
  /** The Core level shown: what the last visit has seen is compared with it. */
  level: number;
  look: Look;
  userId: string | null;
  /** The daily chest is ready to open: the chest of the hero's terrace glows and opens the real thing. */
  chestOpenable: boolean;
  /** The gate on the summit: the next Core level, how close the Core is and what the sign says. */
  gate: GateOptions;
  onSelect: (selection: TrailSelection) => void;
  onTier: (tier: number) => void;
  onNova: () => void;
  onFirstMove: () => void;
  onReady: () => void;
  onFatal: () => void;
  /** What is new since the last visit: a new level (the mountain was built again) or a new step on the same level. */
  onNews?: (kind: "level" | "step") => void;
  /**
   * The farewell to the mountain of the old level (the Core has grown into a new one): the hero walks to its gate, the gate
   * unlocks and opens, the hero goes in, and `onDone` asks for the mountain of the new level. No taps, no record of what is seen.
   */
  farewell?: { onDone: () => void };
  /** What the hero holds and wears (the backpack). */
  loadout: TrailLoadout;
  /** What can be found on this mountain: lying on a step, or in the chest of a step. */
  finds: TrailFind[];
  /** The hero picked something up (it flew into the backpack). */
  onFound: (find: TrailFind) => void;
  /** Mushrooms to gather on the steps: the level (for the places) and the ones already picked. Cosmetic, nothing is paid. */
  forage: { level: number; taken: string[] };
  /** A mushroom of the decor was picked. */
  onForage: (id: string) => void;
  /** A fish was caught at the pond, and the hero tried to fish without a rod. */
  onFish: () => void;
  onNeedRod: () => void;
};

export type TrailEngine = {
  dispose: () => void;
  goToCurrent: () => void;
  visitGrove: (enter?: boolean) => void;
  visitBrook: () => void;
  leaveEncounter: () => void;
  setOverview: (on: boolean) => void;
  markTaken: (index: number) => void;
  /** The hearts over the monster of a task. */
  setHearts: (taskId: string, left: number) => void;
  /** Dresses the hero in what the backpack says. */
  equip: (loadout: TrailLoadout) => void;
  /** The backpack is open: the camera comes close and the hero shows what he wears. */
  setDressing: (on: boolean) => void;
  /** The skinned «Путешественник» instead of the primitive hero. */
  setTraveler: (on: boolean) => void;
};

const SPEED = 3.4;

/** ?hero=traveler turns the skinned look on and remembers it on this device (oa.trail.hero); ?hero=off turns it off again. */
function wantsTraveler(): boolean {
  if (typeof window === "undefined") return false;
  try {
    const asked = new URLSearchParams(window.location.search).get("hero");
    if (asked === "traveler") window.localStorage.setItem("oa.trail.hero", "traveler");
    else if (asked === "off") window.localStorage.removeItem("oa.trail.hero");
    return window.localStorage.getItem("oa.trail.hero") === "traveler";
  } catch { return false; }
}
/** How far the camera may go from the hero (the default view is already far: a tall phone screen shows little around the hero). */
const MAX_DISTANCE = 40;
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const clamp01 = (value: number) => Math.max(0, Math.min(1, value));
const smooth = (value: number) => value * value * (3 - 2 * value);

type After = { step?: number; chest?: number; gate?: boolean; item?: string; blocked?: number | null } | null;

/**
 * «Тропа роста» engine: builds the terraced mountain, runs the hero (free walking on a terrace, platforms between
 * terraces), the camera and the taps. The scene never pays anything: it only shows real progress.
 */
export function startTrailEngine(options: TrailEngineOptions): TrailEngine | null {
  const { host, steps, look, userId, chestOpenable, gate, ready, homeTier, current: currentIndex } = options;
  const farewell = options.farewell ?? null;
  const count = steps.length;
  const base = worldQuality();
  const { reduced } = base;
  const forced = process.env.NODE_ENV !== "production" ? new URLSearchParams(window.location.search).get("q") : null;
  const perfRaw = (() => { try { return window.localStorage.getItem(TRAIL_PERF_KEY); } catch { return null; } })();
  const tierName = forced === "low" || forced === "mid" || forced === "high" ? forced : lifeTier(base.tier, parseTrailPerf(perfRaw, Date.now()));
  const quality = trailQuality({ tier: tierName, pixelRatio: base.pixelRatio }, reduced);

  let renderer: THREE.WebGLRenderer;
  try {
    renderer = new THREE.WebGLRenderer({ antialias: quality.tier !== "low", powerPreference: "high-performance" });
  } catch {
    return null;
  }
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, quality.pixelRatio));
  renderer.setSize(host.clientWidth, host.clientHeight);
  renderer.setClearColor("#d9e0f8");
  if (quality.shadowMap) {
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  }
  host.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  const layout = trailLayout(steps.map((step) => ({ tier: step.tier, kind: step.kind })), options.count);
  const kit = createKit(scene, quality, layout, homeTier);
  const anisotropy = Math.min(renderer.capabilities.getMaxAnisotropy(), quality.tier === "high" ? 8 : 4);

  // Reserve the bank before scattering plants and collectibles.
  const pickables: THREE.Object3D[] = [];
  const brook = !farewell && options.brookOpen !== undefined
    ? buildBrook(kit, pickables, userId ?? "", options.brookOpen) : null;

  const grove = !farewell && options.groveOpen !== undefined
    ? buildGrove(kit, pickables, options.groveOpen) : null;

  // The world.
  const grounds = buildTerrain(kit, anisotropy);
  buildPaths(kit, anisotropy);
  buildFlora(kit, anisotropy);
  buildCamp(kit);
  buildPond(kit);
  buildBanners(kit);
  const wayAnchor = options.current >= 0 ? layout.stepSpot[options.current] : layout.tiers[homeTier].landUp;
  if (!farewell) buildWayLights(kit, homeTier, { lamps: options.lamps?.lit ?? 0, today: options.lamps?.today ?? false, anchor: wayAnchor });
  const day = daylightFor(trailHour(new Date(), (() => { try { return new URLSearchParams(window.location.search).get("time") ?? window.localStorage.getItem("oa.trail.time"); } catch { return null; } })()));
  buildSky(kit, day);
  buildLights(kit, day);
  // Clouds and the sea of clouds take the colour of the hour.
  const cloudTint = new THREE.Color(day.cloud);
  scene.traverse((child) => {
    const material = (child as THREE.Mesh).material as THREE.Material | undefined;
    if (material && (material instanceof THREE.SpriteMaterial || material instanceof THREE.MeshBasicMaterial) && material.transparent && material.fog) material.color.multiply(cloudTint);
  });
  buildNight(kit, day);
  // The stage: stones, platforms, gate, chests.
  const summitTier = layout.tiers.length - 1;
  const doneCount = steps.filter((step) => step.state === "done").length;
  const gateOpen = ready[summitTier - 1] === true;
  const bursts = buildBursts(kit);
  const marker = buildMarker(kit);

  // What the last visit saw: the tasks that were done, the Core level and the step. Whatever is new is walked over in front
  // of the person: the stones light up one by one and the platforms that woke up carry the hero up to the current step.
  const seenKey = trailSeenKey(userId);
  let seen: TrailSeen | null = null;
  if (!farewell) { try { seen = parseTrailSeen(window.localStorage.getItem(seenKey)); } catch { /* storage off or broken */ } }
  const seenDone = new Set(seen?.done ?? []);
  // While a tour is on, the record keeps the old level and step: a visit closed halfway repeats the tour.
  const writeSeen = (final: boolean) => {
    // The farewell to an old mountain leaves the record as it is: the mountain of the new level reads it to tell what is new.
    if (farewell) return;
    try {
      window.localStorage.setItem(seenKey, JSON.stringify({ done: [...seenDone], level: final ? options.level : seen?.level ?? options.level, step: final ? homeTier : seen?.step ?? homeTier }));
    } catch { /* storage off */ }
  };
  const fresh = seen ? steps.map((step, index) => ({ step, index })).filter(({ step }) => step.state === "done" && !seenDone.has(step.id)).map(({ index }) => index) : [];
  if (!seen) steps.forEach((step) => { if (step.state === "done") seenDone.add(step.id); });
  // A new level is a new mountain, and the hero starts at its foot; on the same level from the step of the last visit.
  const startTier = !seen ? homeTier : seen.level === options.level ? Math.min(seen.step ?? homeTier, homeTier) : 0;
  const touring = seen !== null && (fresh.length > 0 || startTier < homeTier);
  const news = trailNews(seen, options.level, homeTier);
  if (!touring) writeSeen(true);
  let tourOn = touring;
  const homeSpot = (): { x: number; z: number } => (currentIndex >= 0 ? layout.stepSpot[currentIndex] : layout.tiers[homeTier].landUp);
  const saveSeen = (step: number) => {
    const info = steps[step];
    if (!info || info.state !== "done" || seenDone.has(info.id)) return;
    seenDone.add(info.id);
    writeSeen(!tourOn);
  };

  const stones = buildStones(kit, steps, steps.map((_, index) => !fresh.includes(index)), pickables);
  const pads = buildPads(kit, ready, options.pads, pickables);
  const gateCtl = buildGate(kit, gate, pickables);
  if (!farewell && options.wishTitle) buildBeacon(kit, pickables, { title: options.wishTitle, progress: gate.progress, tier: summitTier });
  const chests = buildChests(kit, chestOpenable ? Math.min(homeTier, layout.count - 1) : null, pickables, bursts);


  // The living things.
  const blob = quality.shadowMap === 0 ? textures.blobTexture() : null;
  let hero = buildHero(look, blob);
  scene.add(hero.group);
  pickables.push(hero.hit);
  let lastLoadout: HeroLoadout | null = null;
  let gone = false;
  // Optional skinned look («Путешественник»): chosen in the backpack (or by ?hero=traveler), swapped in once the model has loaded.
  const swapHero = (next: HeroRig) => {
    next.group.position.copy(hero.group.position);
    next.group.rotation.copy(hero.group.rotation);
    scene.remove(hero.group);
    const at = pickables.indexOf(hero.hit);
    if (at >= 0) pickables[at] = next.hit;
    disposeScene(hero.group);
    hero = next;
    scene.add(hero.group);
    if (lastLoadout) hero.equip(lastLoadout);
  };
  let travelerOn = false;
  const setTraveler = (on: boolean) => {
    if (on === travelerOn) return;
    travelerOn = on;
    if (!on) { swapHero(buildHero(look, blob)); return; }
    void loadTraveler().then((source) => {
      if (gone || !travelerOn) return;
      swapHero(buildTravelerHero(source, blob));
    }).catch(() => { travelerOn = false; /* the primitive hero stays */ });
  };
  if (wantsTraveler()) setTraveler(true);
  const toLoadout = (next: TrailLoadout): HeroLoadout => {
    const hat = next.hat ? buildHat(next.hat) : null;
    return {
      hand: next.hand ? buildHeld(next.hand) : null,
      hat: hat ? { object: hat, coversHair: Boolean(trailItem(next.hat)?.coversHair) } : null,
      top: next.top ? buildTop(next.top) : null
    };
  };
  lastLoadout = toLoadout(options.loadout);
  hero.equip(lastLoadout);
  buildNova(kit, pickables, "/nova-fox-robot.webp");
  const slimes = buildSlimes(kit, pickables, bursts, blob, userId ?? "");

  // Fog of discovery: from afar the monsters, finds and chests are only dark silhouettes; they show themselves when the hero is close.
  // The mountain itself stays clear. The chest of the day (real) glows from afar on purpose and is not hidden.
  const mystery = createMystery();
  // The obstacle's monster sits near the hero's start, to the right of the lamps, where the first picture shows it.
  const obstacleSpot = () => {
    for (let ring = 0; ring < 4; ring += 1) {
      for (let k = 0; k < 8; k += 1) {
        const angle = Math.PI / 2 - 0.95 + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * 0.3;
        const px = wayAnchor.x + Math.cos(angle) * (2.9 + ring * 0.5);
        const pz = wayAnchor.z + Math.sin(angle) * (2.9 + ring * 0.5);
        if (!isFreeAt(layout, homeTier, px, pz, 0.45, { edge: 0.8, pathGap: 0.35 })) continue;
        if (kit.blockers[homeTier].some((circle) => Math.hypot(circle.x - px, circle.z - pz) < circle.r + 0.5)) continue;
        return { x: px, z: pz };
      }
    }
    return null;
  };
  if (!farewell && options.obstacle) slimes.carryObstacle(homeTier, options.obstacle.label, options.obstacle.beaten, options.obstacle.fresh, obstacleSpot());
  // The monsters of the tasks stand by their stones (the current one first); the tamed companion walks with the hero.
  if (!farewell && options.hunt) {
    const around = (c: { x: number; z: number }, radius: number, angle0: number): { x: number; z: number } | null => {
      for (let ring = 0; ring < 3; ring += 1) {
        for (let k = 0; k < 8; k += 1) {
          const angle = angle0 + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * 0.55;
          const px = c.x + Math.cos(angle) * (radius + ring * 0.4);
          const pz = c.z + Math.sin(angle) * (radius + ring * 0.4);
          if (!isFreeAt(layout, homeTier, px, pz, 0.4, { edge: 0.8, pathGap: 0.1 })) continue;
          if (kit.blockers[homeTier].some((circle) => Math.hypot(circle.x - px, circle.z - pz) < circle.r + 0.45)) continue;
          return { x: px, z: pz };
        }
      }
      return null;
    };
    const targets = steps.map((step, index) => ({ step, index }))
      .filter(({ step, index }) => layout.stepTier[index] === homeTier && (step.state === "current" || step.state === "open"))
      .sort((a, b) => (a.step.state === "current" ? -1 : 0) - (b.step.state === "current" ? -1 : 0))
      .slice(0, 3);
    for (const { step, index } of targets) {
      const spot = around(layout.stepSpot[index], 1.2, Math.PI * 0.5 + index * 0.9);
      if (spot) slimes.spawnTask(layout.stepTier[index], spot, step.id, options.hunt.left[step.id] ?? 3);
    }
    if (options.hunt.companion) {
      const spot = around(wayAnchor, 1.5, Math.PI * 1.1);
      if (spot) slimes.spawnCompanion(homeTier, spot, options.hunt.companion);
    }
  }
  slimes.roots.forEach((root, i) => mystery.add(root, slimes.kinds[i]));
  for (const chest of chests) if (!chest.real) mystery.add(chest.root);
  buildBirds(kit);
  buildButterflies(kit);
  buildAmbient(kit);

  // Where the hero is: at the start of the tour over what is new, or already where it belongs.
  let tier = touring ? startTier : homeTier;
  let x = touring ? layout.tiers[startTier].landUp.x : homeSpot().x;
  let z = touring ? layout.tiers[startTier].landUp.z : homeSpot().z;
  const groundY = (t: number, px: number, pz: number): number => {
    const l = layout.tiers[t];
    let bump = 0;
    for (const spot of l.stones) bump = Math.max(bump, 0.17 * smooth(clamp01((0.8 - Math.hypot(spot.x - px, spot.z - pz)) / 0.25)));
    if (l.padUp) bump = Math.max(bump, 0.14 * smooth(clamp01((1.0 - Math.hypot(l.padUp.x - px, l.padUp.z - pz)) / 0.25)));
    return l.tier.y + bump;
  };
  let y = groundY(tier, x, z);
  let yaw = 0;
  let yawTarget = 0;
  options.onTier(tier);

  // The backpack on the mountain: something lies on a step (a loose find) or waits in the chest of a step (a chest find; the
  // chest glimmers). Taking it is cosmetic: the item flies into the backpack, nothing is paid and no task depends on it. The
  // chest of the day on the hero's step is the real one and has no finds.
  const realChestTier = chestOpenable ? Math.min(homeTier, layout.count - 1) : null;
  const findsHere = farewell ? [] : options.finds.filter((find) => find.tier >= 0 && find.tier < layout.count && !(find.kind === "chest" && find.tier === realChestTier));
  type Pickup = {
    find: TrailFind;
    group: THREE.Group;
    floater: THREE.Group;
    glow: THREE.Sprite;
    ring: THREE.Mesh | null;
    hit: THREE.Mesh | null;
    x: number;
    z: number;
    phase: number;
    /** idle: lies there; rise: comes out of the chest; fly: on its way to the hero; done: in the backpack. */
    state: "idle" | "rise" | "fly" | "done";
    t: number;
    from: THREE.Vector3;
  };
  const pickups: Pickup[] = [];
  const chestFinds = new Map<number, TrailFind>();
  const glowMap = findsHere.length > 0 ? textures.glowTexture() : null;
  const spark = new THREE.Vector3();
  const itemSpot = (find: TrailFind): { x: number; z: number } => {
    // A glade lies off the road, at the side of the terrace.
    const spot = freeSpot(layout, find.tier, lootRng(find), find.kind === "glade" ? { r: 1.1, edge: 1.4, zone: "sides", avoid: kit.avoid[find.tier], tries: 200 } : { r: 0.6, edge: 1.2, avoid: kit.avoid[find.tier], tries: 160 });
    if (spot) return spot;
    const land = layout.tiers[find.tier].landUp;
    return clampWalk(layout, find.tier, land.x + 1.8, land.z);
  };
  const makePickup = (find: TrailFind, spot: { x: number; z: number }, fromChest: boolean): Pickup | null => {
    const display = buildDisplay(find.item);
    if (!display || !glowMap) return null;
    const color = rarityColor(find.item);
    const group = new THREE.Group();
    group.position.set(spot.x, layout.tiers[find.tier].tier.y, spot.z);
    const floater = new THREE.Group();
    display.object.scale.setScalar(display.display);
    display.object.rotation.x = display.tilt * 0.6;
    floater.add(display.object);
    const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowMap, color, transparent: true, opacity: 0.7, blending: THREE.AdditiveBlending, depthWrite: false }));
    glow.scale.setScalar(2.1);
    floater.add(glow);
    floater.position.y = fromChest ? 0.5 : 0.95;
    group.add(floater);
    let ring: THREE.Mesh | null = null;
    let hit: THREE.Mesh | null = null;
    if (!fromChest) {
      ring = new THREE.Mesh(
        new THREE.RingGeometry(0.4, 0.52, 28),
        new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide })
      );
      ring.rotation.x = -Math.PI / 2;
      ring.position.y = 0.04;
      group.add(ring);
      if (find.kind === "glade") {
        // The clearing: a wide soft ring on the grass and a few flowers around it.
        const clearing = new THREE.Mesh(new THREE.RingGeometry(0.95, 1.12, 40), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.4, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
        clearing.rotation.x = -Math.PI / 2;
        clearing.position.y = 0.035;
        group.add(clearing);
        const bloom = new THREE.SphereGeometry(0.075, 6, 5);
        const petals = [new THREE.MeshLambertMaterial({ color: "#ff8fb3" }), new THREE.MeshLambertMaterial({ color: "#ffe27a" }), new THREE.MeshLambertMaterial({ color: "#ffffff" })];
        for (let i = 0; i < 9; i += 1) {
          const a = (i / 9) * Math.PI * 2 + 0.3;
          const flower = new THREE.Mesh(bloom, petals[i % 3]);
          flower.position.set(Math.cos(a) * 1.0, 0.1, Math.sin(a) * 1.0);
          group.add(flower);
        }
      }
      hit = hitArea(new THREE.SphereGeometry(0.8, 8, 6), { kind: "item", id: find.id });
      hit.position.y = 0.9;
      group.add(hit);
      pickables.push(hit);
    }
    kit.scene.add(group);
    if (!fromChest) mystery.add(group);
    const pickup: Pickup = { find, group, floater, glow, ring, hit, x: spot.x, z: spot.z, phase: lootRng(find)() * Math.PI * 2, state: fromChest ? "rise" : "idle", t: 0, from: new THREE.Vector3() };
    pickups.push(pickup);
    return pickup;
  };
  for (const find of findsHere) {
    if (find.kind === "loose" || find.kind === "glade") {
      const spot = itemSpot(find);
      makePickup(find, spot, false);
      kit.avoid[find.tier].push({ x: spot.x, z: spot.z, r: find.kind === "glade" ? 1.1 : 0.6 });
    } else if (chests.some((chest) => chest.tier === find.tier)) {
      chestFinds.set(find.tier, find);
      chests.find((chest) => chest.tier === find.tier)?.hint(true);
    }
  }

  // Camera.
  const aspectOf = () => host.clientWidth / Math.max(1, host.clientHeight);
  // A tall mountain (a high level has many steps) needs a farther overview, a longer view and more distant fog.
  const wide = Math.max(1, (layout.count + 1) / 5);
  const overviewDistance = Math.min(420, 46 * Math.pow(wide, 0.95));
  const camera = new THREE.PerspectiveCamera(aspectOf() < 0.9 ? 58 : 48, aspectOf(), 0.3, Math.max(360, overviewDistance * 2.6));
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;
  controls.dampingFactor = 0.09;
  controls.enablePan = false;
  controls.rotateSpeed = 0.7;
  controls.minDistance = 4.5;
  controls.maxDistance = MAX_DISTANCE;
  // The farewell is a short film: the camera follows the hero and goes to the gate by itself.
  controls.enabled = !farewell;
  controls.minPolarAngle = 0.35;
  controls.maxPolarAngle = 1.38;
  // A full turn around the hero is allowed (no limit on the side angle); only the tilt is kept above the ground.
  controls.minAzimuthAngle = -Infinity;
  controls.maxAzimuthAngle = Infinity;
  const heroFocus = new THREE.Vector3();
  // Where the camera looks on the ground (a unit vector). The aim point sits ahead of the hero along this direction, not along a
  // fixed world axis, so turning the view left or right keeps the hero in the same place on the screen.
  let lookX = 0;
  let lookZ = -1;
  const updateLook = () => {
    const dx = controls.target.x - camera.position.x;
    const dz = controls.target.z - camera.position.z;
    const length = Math.hypot(dx, dz);
    if (length > 0.01) { lookX = dx / length; lookZ = dz / length; }
  };
  // The camera looks at the hero (a little ahead of him, so he stands slightly below the centre of the screen, clear of the
  // top bar), in whatever direction the view is turned. The aim point follows the direction of the gaze, never a fixed world axis.
  const focusOf = () => {
    const ahead = layout.count <= 1 ? 2.2 : 0.9;
    return heroFocus.set(x + lookX * ahead, y + 1.1, z + lookZ * ahead);
  };
  // On opening the view is from above, at an angle and far: a tall phone screen is narrow, and close by it shows only the hero.
  const portrait = aspectOf() < 0.9;
  controls.target.copy(focusOf());
  camera.position.set(controls.target.x + 1.4, controls.target.y + (portrait ? 17 : 9.5), controls.target.z + (portrait ? 17.5 : 15));
  controls.update();
  const previousTarget = controls.target.clone();
  const frameInfo: FrameInfo = { camera, hero: new THREE.Vector3(x, y, z), heroTier: tier };

  // What the hero is doing.
  type Mode = "idle" | "walk" | "charge" | "jump" | "enter";
  let mode: Mode = "idle";
  let legs: Leg[] = [];
  let leg: Leg | null = null;
  let after: After = null;
  let stall = 0;
  let chargeT = 0;
  let chargingPad: (typeof pads)[number] | null = null;
  const CHARGE = reduced ? 0.35 : farewell ? 0.6 : 0.8;
  const speed = farewell ? SPEED * 1.2 : SPEED;
  const jump = { t: 0, dur: 1.1, arc: 1.8, from: new THREE.Vector3(), to: new THREE.Vector3(), toTier: 0 };
  let walkBlend = 0;
  let jumpAmount = 0;
  let crouchAmount = 0;
  let waveT = 0;
  let idleTime = 0;
  let lastStone = -1;
  let dustTimer = 0;
  let decorNoted = false;
  let moved = false;
  if (process.env.NODE_ENV !== "production") {
    const point = new THREE.Vector3();
    (window as unknown as { __trail?: unknown }).__trail = {
      renderer,
      scene,
      quality,
      layout,
      steps,
      camera,
      controls,
      state: () => ({ tier, x, y, z, mode, legs: legs.length, finale: finale?.stage ?? null }),
      slimePos: (id: number) => slimes.position(id),
      pickups: () => pickups.map((pickup) => ({ id: pickup.find.id, item: pickup.find.item, tier: pickup.find.tier, kind: pickup.find.kind, state: pickup.state, x: pickup.x, z: pickup.z })),
      tapPond: () => tapPond(),
      tapShroom: (id: string) => tapItem(id),
      pond: () => (pond ? { x: pond.x, z: pond.z, r: pond.r, tier: pond.tier } : null),
      shrooms: () => shrooms.map((item) => ({ id: item.id, tier: item.tier, x: item.x, z: item.z, taken: item.taken })),
      chestFindTiers: () => [...chestFinds.keys()],
      pickPos: (kind: string, onTier?: number) => {
        const found = pickables.find((object) => {
          const pick = object.userData?.pick as { kind?: string; tier?: number } | undefined;
          return pick?.kind === kind && (onTier === undefined || pick.tier === onTier);
        });
        if (!found) return null;
        const at = found.getWorldPosition(new THREE.Vector3());
        return { x: at.x, y: at.y, z: at.z };
      },
      project: (px: number, py: number, pz: number) => {
        point.set(px, py, pz).project(camera);
        const rect = renderer.domElement.getBoundingClientRect();
        return { x: (point.x * 0.5 + 0.5) * rect.width + rect.left, y: (-point.y * 0.5 + 0.5) * rect.height + rect.top };
      }
    };
  }

  const waveNow = () => { waveT = 1.6; idleTime = 0; };
  const here = () => ({ tier, x, z });

  // Finds: from lying on a step (or coming out of a chest) to the hero's chest and into the backpack.
  const flyTarget = new THREE.Vector3();
  // The mushrooms of the decor can be picked: a tap on one, the hero walks over and it vanishes into the backpack counter
  // (no sound). Fishing: with the rod in hand a tap on the pond sends the hero to the shore; after a while a fish bites.
  type Shroom = { id: string; index: number; tier: number; x: number; z: number; taken: boolean };
  const takenShrooms = new Set(options.forage.taken);
  const shrooms: Shroom[] = farewell ? [] : kit.shrooms.map((item, index) => ({ id: `M${options.forage.level}:${item.tier}:${index}`, index, tier: item.tier, x: item.x, z: item.z, taken: takenShrooms.has(`M${options.forage.level}:${item.tier}:${index}`) }));
  const hideShroom = (shroom: Shroom) => {
    const mesh = kit.shroomMesh;
    const info = kit.shrooms[shroom.index];
    if (!mesh || !info) return;
    mesh.setMatrixAt(shroom.index, new THREE.Matrix4().makeScale(0, 0, 0).setPosition(info.x, info.y, info.z));
    mesh.instanceMatrix.needsUpdate = true;
  };
  for (const shroom of shrooms) if (shroom.taken) hideShroom(shroom);
  const pickShroom = (shroom: Shroom) => {
    if (shroom.taken) return;
    shroom.taken = true;
    hideShroom(shroom);
    bursts.emit(spark.set(shroom.x, layout.tiers[shroom.tier].tier.y + 0.2, shroom.z), "#ffe2a0", 10, 0.5);
    waveNow();
    options.onForage(shroom.id);
  };
  const shroomNear = (tierAt: number, px: number, pz: number, reach: number): Shroom | null => {
    let best: Shroom | null = null;
    let bestD = reach;
    for (const shroom of shrooms) {
      if (shroom.taken || shroom.tier !== tierAt) continue;
      const d = Math.hypot(shroom.x - px, shroom.z - pz);
      if (d < bestD) { best = shroom; bestD = d; }
    }
    return best;
  };

  let handKey: string | null = options.loadout.hand;
  const pond = kit.pond;
  let pondHit: THREE.Mesh | null = null;
  if (pond && !farewell) {
    pondHit = hitArea(new THREE.CylinderGeometry(pond.r + 0.3, pond.r + 0.3, 0.4, 14), { kind: "item", id: "pond" });
    pondHit.position.set(pond.x, layout.tiers[pond.tier].tier.y + 0.1, pond.z);
    kit.scene.add(pondHit);
    pickables.push(pondHit);
  }
  type Fishing = { t: number; bite: number; float: THREE.Mesh; phase: "wait" | "bite" };
  let fishing: Fishing | null = null;
  const stopFishing = () => {
    if (!fishing) return;
    kit.scene.remove(fishing.float);
    fishing.float.geometry.dispose();
    (fishing.float.material as THREE.Material).dispose();
    fishing = null;
  };
  const startFishing = () => {
    if (!pond || handKey !== "rod" || fishing) return;
    const angle = Math.atan2(z - pond.z, x - pond.x);
    const bob = new THREE.Mesh(new THREE.SphereGeometry(0.07, 8, 6), new THREE.MeshBasicMaterial({ color: "#ff4d3d" }));
    bob.position.set(pond.x + Math.cos(angle) * pond.r * 0.55, layout.tiers[pond.tier].tier.y + 0.08, pond.z + Math.sin(angle) * pond.r * 0.55);
    kit.scene.add(bob);
    fishing = { t: 0, bite: 2.5 + Math.random() * 3.5, float: bob, phase: "wait" };
    yawTarget = Math.atan2(pond.x - x, pond.z - z);
  };
  const updateFishing = (dt: number, elapsed: number) => {
    if (!fishing || !pond) return;
    if (mode !== "idle" || handKey !== "rod") { stopFishing(); return; }
    fishing.t += dt;
    const baseY = layout.tiers[pond.tier].tier.y + 0.08;
    if (fishing.phase === "wait") {
      fishing.float.position.y = baseY + Math.sin(elapsed * 2.2) * 0.012;
      if (fishing.t >= fishing.bite) { fishing.phase = "bite"; fishing.t = 0; }
    } else {
      // The float dips a few times, then the fish is on the hook.
      fishing.float.position.y = baseY - Math.abs(Math.sin(fishing.t * 9)) * 0.06;
      if (fishing.t >= 0.9) {
        bursts.emit(spark.set(fishing.float.position.x, baseY + 0.1, fishing.float.position.z), "#bfe9ff", 22, 0.8);
        waveNow();
        stopFishing();
        options.onFish();
      }
    }
  };
  const tapPond = () => {
    if (!pond) return;
    if (handKey !== "rod") { options.onNeedRod(); return; }
    // Stand on the shore on the hero's side of the pond.
    const angle = Math.atan2(z - pond.z, x - pond.x);
    const goal = clampWalk(layout, pond.tier, pond.x + Math.cos(angle) * (pond.r + 0.75), pond.z + Math.sin(angle) * (pond.r + 0.75));
    if (tier === pond.tier && Math.hypot(goal.x - x, goal.z - z) < 0.9) { startFishing(); return; }
    goTo(pond.tier, goal.x, goal.z, { item: "pond" });
  };
  const beginFlight = (pickup: Pickup) => {
    if (pickup.state === "fly" || pickup.state === "done") return;
    pickup.state = "fly";
    pickup.t = 0;
    pickup.floater.getWorldPosition(pickup.from);
    pickup.group.position.copy(pickup.from);
    pickup.floater.position.set(0, 0, 0);
    pickup.floater.scale.setScalar(1);
    if (pickup.ring) pickup.ring.visible = false;
    if (pickup.hit) {
      const at = pickables.indexOf(pickup.hit);
      if (at >= 0) pickables.splice(at, 1);
      pickup.hit = null;
    }
    playUiSound("action");
  };
  const arrive = (pickup: Pickup) => {
    pickup.state = "done";
    pickup.group.visible = false;
    bursts.emit(spark.set(x, y + 1.0, z), rarityColor(pickup.find.item), 26, 0.9);
    playUiSound("reward");
    waveNow();
    options.onFound(pickup.find);
  };
  const updatePickups = (dt: number, elapsed: number) => {
    for (const pickup of pickups) {
      if (pickup.state === "done") continue;
      if (pickup.state === "idle") {
        pickup.floater.position.y = 0.95 + Math.sin(elapsed * 2 + pickup.phase) * 0.12;
        pickup.floater.rotation.y = elapsed * 1.1 + pickup.phase;
        pickup.glow.material.opacity = 0.55 + Math.sin(elapsed * 3 + pickup.phase) * 0.2;
        pickup.ring?.scale.setScalar(1 + Math.sin(elapsed * 2.4 + pickup.phase) * 0.07);
        continue;
      }
      pickup.t += dt;
      if (pickup.state === "rise") {
        // Out of the open chest: up and growing, then on to the hero.
        const k = smooth(clamp01(pickup.t / 0.9));
        pickup.floater.position.y = lerp(0.5, 1.75, k);
        pickup.floater.scale.setScalar(lerp(0.35, 1, k));
        pickup.floater.rotation.y = elapsed * 2.2;
        if (pickup.t >= 1.0) beginFlight(pickup);
      } else {
        const k = smooth(clamp01(pickup.t / 0.55));
        flyTarget.set(x, y + 1.0, z);
        pickup.group.position.lerpVectors(pickup.from, flyTarget, k);
        pickup.floater.scale.setScalar(lerp(1, 0.35, k));
        pickup.floater.rotation.y = elapsed * 6;
        if (pickup.t >= 0.55) arrive(pickup);
      }
    }
  };
  /** The hero walks over something lying on his step: it jumps into the backpack. */
  const checkPickups = () => {
    if (mode === "jump" || mode === "charge" || mode === "enter") return;
    for (const pickup of pickups) {
      if (pickup.state === "idle" && pickup.hit && pickup.find.tier === tier && Math.hypot(pickup.x - x, pickup.z - z) < 0.85) beginFlight(pickup);
    }
  };
  /** The hero opened the chest of this step: what waits inside comes out. */
  const openChestFind = (chestTier: number): boolean => {
    const find = chestFinds.get(chestTier);
    const chest = chests.find((item) => item.tier === chestTier);
    if (!find || !chest) return false;
    chestFinds.delete(chestTier);
    chest.hint(false);
    makePickup(find, chest.spot, true);
    return true;
  };

  /** The backpack changed what the hero holds and wears. */
  const equip = (next: TrailLoadout) => {
    lastLoadout = toLoadout(next);
    handKey = next.hand;
    hero.equip(lastLoadout);
    bursts.emit(spark.set(x, y + 1.0, z), "#ffffff", 16, 0.7);
  };

  // The backpack is open: the camera comes close to the hero and puts him above the sheet, and a tap on the scene only makes
  // him wave. Closing it takes the camera back to where the person had it.
  let dressing = false;
  const dressOffset = new THREE.Vector3(1.0, 1.6, 6.2);
  const savedOffset = new THREE.Vector3();
  let hasSaved = false;
  const dressFocus = () => heroFocus.set(x, y - 0.55, z);
  const setDressing = (on: boolean) => {
    if (farewell || on === dressing) return;
    dressing = on;
    options.onSelect(null);
    if (on) {
      setOverview(false);
      savedOffset.copy(camera.position).sub(controls.target);
      hasSaved = true;
      dressOffset.z = aspectOf() < 0.9 ? 6.2 : 7.2;
      cine.on = true;
      cine.follow = true;
      cine.offset.copy(dressOffset);
      cine.holdUntil = time + 1.4;
    } else if (hasSaved) {
      hasSaved = false;
      cine.offset.copy(savedOffset);
      cine.holdUntil = time + 1.4;
    }
  };

  // The farewell finale at the gate: the camera comes close, the gate unlocks and opens, the hero cheers and walks in.
  type Finale = { stage: "approach" | "unlock" | "cheer" | "enter" | "done"; t: number };
  let finale: Finale | null = null;
  let farewellDone = false;
  const gateLight = new THREE.Vector3(layout.gate.x, layout.gate.y + 2.0, layout.gate.z + 0.9);
  // The camera led by the scene itself: at the gate in the farewell, close to the hero while the backpack is open.
  // `holdUntil` is how long it keeps the wanted offset; `follow` goes back to following the hero.
  const cine = { on: false, follow: false, holdUntil: 0, target: new THREE.Vector3(layout.gate.x, layout.gate.y + 2.2, layout.gate.z + 0.5), offset: new THREE.Vector3(0, 2.4, 11.5) };
  const ENTER_SPEED = 1.9;
  /** The marble steps in front of the gate (local z in front of it: the first step is 0.1 high, the top is 0.3). */
  const stairHeight = (localZ: number) => (localZ > 1.85 ? 0.1 : localZ > 1.3 ? 0.2 : 0.3);
  const beginFinale = () => {
    finale = { stage: "approach", t: 0 };
    cine.on = true;
    cine.follow = false;
    cine.holdUntil = Infinity;
    yawTarget = Math.PI;
    options.onSelect(null);
  };

  const startNext = () => {
    leg = legs.shift() ?? null;
    if (!leg) {
      mode = "idle";
      idleTime = 0;
      marker.hide();
      onIdle();
      return;
    }
    if (leg.kind === "walk") {
      mode = "walk";
      stall = 0;
    } else if (leg.kind === "drop") {
      // Down needs no platform: a hop off the edge onto the terrace below, in front of the wall.
      const { edge, land } = dropSpots(layout, leg.from, x, z);
      const toY = layout.tiers[leg.to].tier.y;
      // A hero who stopped short of the edge (something in his way) jumps a little higher to clear it.
      const inside = Math.max(0, edge.z - z);
      jump.from.set(x, y, z);
      jump.to.set(land.x, toY, land.z);
      jump.toTier = leg.to;
      jump.t = 0;
      jump.dur = (reduced ? 0.5 : 0.66) + Math.abs(toY - y) * 0.05 + inside * 0.2;
      jump.arc = 1.0 + inside * 0.5;
      mode = "jump";
      trackProductEvent("trail_dropped", {});
      playUiSound("action");
    } else {
      const { from } = leg;
      mode = "charge";
      chargeT = 0;
      chargingPad = pads.find((pad) => pad.tier === from && pad.kind === "up") ?? null;
    }
  };

  const touchStone = (step: number) => {
    const info = steps[step];
    if (!info || info.state === "ahead") return;
    const first = !stones.isLit(step);
    stones.light(step);
    const spot = layout.stepSpot[step];
    bursts.emit(new THREE.Vector3(spot.x, layout.tiers[layout.stepTier[step]].tier.y + 0.2, spot.z), stones.colorOf(step), first ? 30 : 10, first ? 1 : 0.5);
    playUiSound("action");
    saveSeen(step);
  };

  const askPad = (tierIndex: number) => options.onSelect({ kind: "pad", tier: tierIndex });

  function onIdle() {
    const arrival = after;
    after = null;
    if (tourOn) {
      // The tour over what is new is over: the visit has seen everything up to the person's step now.
      tourOn = false;
      writeSeen(true);
    }
    if (arrival?.step !== undefined) {
      touchStone(arrival.step);
      options.onSelect({ kind: "stone", index: arrival.step });
      return;
    }
    if (arrival?.item === "pond") { startFishing(); return; }
    if (arrival?.item !== undefined) {
      const shroom = shrooms.find((item) => item.id === arrival.item);
      if (shroom && !shroom.taken && shroom.tier === tier && Math.hypot(shroom.x - x, shroom.z - z) < 1.4) {
        pickShroom(shroom);
        return;
      }
      const pickup = pickups.find((item) => item.find.id === arrival.item);
      // Arrived next to it: it jumps into the backpack. A way that was blocked by a sleeping platform says so below.
      if (pickup && pickup.state === "idle" && pickup.find.tier === tier && Math.hypot(pickup.x - x, pickup.z - z) < 1.4) {
        beginFlight(pickup);
        return;
      }
    }
    if (arrival?.gate && farewell) {
      beginFinale();
      return;
    }
    if (arrival?.gate) {
      playUiSound("reward");
      options.onSelect({ kind: "gate" });
      return;
    }
    if (arrival?.chest !== undefined) {
      const chest = chests.find((item) => item.tier === arrival.chest);
      if (chest && !chest.real) {
        chest.open();
        playUiSound("chestOpen");
        waveNow();
        // A chest with something in it says nothing about being only an ornament.
        if (openChestFind(arrival.chest)) return;
        if (!decorNoted) {
          decorNoted = true;
          options.onSelect({ kind: "decor" });
        }
      }
      return;
    }
    // Standing on a platform: a ready one lifts you, a sleeping one says why.
    const l = layout.tiers[tier];
    if (padAt(l, x, z) === "up") {
      if (ready[tier]) {
        legs.push({ kind: "launch", from: tier, to: tier + 1 });
        startNext();
      } else askPad(tier);
    } else if (arrival?.blocked !== undefined && arrival.blocked !== null) {
      askPad(arrival.blocked);
    }
  }

  const pushOut = (px: number, pz: number) => {
    let nx = px;
    let nz = pz;
    for (let pass = 0; pass < 2; pass += 1) {
      for (const circle of kit.blockers[tier]) {
        const d = Math.hypot(nx - circle.x, nz - circle.z);
        const min = circle.r + HERO_R;
        if (d < min) {
          const k = min / (d || 0.001);
          nx = circle.x + (nx - circle.x) * k;
          nz = circle.z + (nz - circle.z) * k;
        }
      }
      const clamped = clampWalk(layout, tier, nx, nz);
      nx = clamped.x;
      nz = clamped.z;
    }
    return { x: nx, z: nz };
  };

  const goTo = (goalTier: number, gx: number, gz: number, next: After) => {
    if (mode === "charge" || mode === "jump") return;
    if (!moved) { moved = true; options.onFirstMove(); }
    const route = planRoute(layout, ready, here(), { tier: goalTier, x: gx, z: gz });
    legs = route.legs;
    if (next?.step !== undefined) {
      const last = legs[legs.length - 1];
      if (last?.kind === "walk") last.step = next.step;
    }
    after = { ...next, blocked: route.blockedAt };
    const final = legs[legs.length - 1];
    if (final?.kind === "walk") marker.show(final.x, layout.tiers[final.tier].tier.y, final.z, route.blockedAt !== null ? "#a9b4e6" : "#ffffff");
    options.onSelect(null);
    startNext();
  };

  const tapStone = (step: number) => {
    const info = steps[step];
    if (!info) return;
    trackProductEvent("trail_stone_tapped", { state: info.state });
    if (info.state === "ahead") {
      options.onSelect({ kind: "stone", index: step });
      return;
    }
    const spot = layout.stepSpot[step];
    goTo(layout.stepTier[step], spot.x, spot.z, { step });
  };

  const goToCurrent = () => {
    if (currentIndex >= 0) tapStone(currentIndex);
    else {
      const land = layout.tiers[homeTier].landUp;
      goTo(homeTier, land.x, land.z, null);
    }
  };

  function tapGate() {
    options.onSelect({ kind: "gate" });
    if (gateOpen) goTo(summitTier, layout.gateStand.x, layout.gateStand.z, { gate: true });
  }

  const tapPad = (padTier: number) => {
    const spot = layout.tiers[padTier].padUp;
    if (spot) goTo(padTier, spot.x, spot.z, null);
  };

  const tapChest = (chestTier: number) => {
    const chest = chests.find((item) => item.tier === chestTier);
    if (!chest) return;
    const stand = clampWalk(layout, chestTier, chest.stand.x, chest.stand.z);
    if (chest.real) {
      trackProductEvent("trail_chest_tapped", {});
      goTo(chestTier, stand.x, stand.z, null);
      options.onSelect({ kind: "chest" });
      return;
    }
    goTo(chestTier, stand.x, stand.z, { chest: chestTier });
  };

  const tapItem = (id: string) => {
    if (id === "pond") { tapPond(); return; }
    const shroom = shrooms.find((item) => item.id === id);
    if (shroom) { if (!shroom.taken) goTo(shroom.tier, shroom.x, shroom.z, { item: id }); return; }
    const pickup = pickups.find((item) => item.find.id === id);
    if (!pickup || pickup.state !== "idle") return;
    goTo(pickup.find.tier, pickup.x, pickup.z, { item: id });
  };

  let atEncounter: "brook" | "grove" | null = null;
  const beforeEncounter = new THREE.Vector3();
  const focusEncounter = (kind: "brook" | "grove", gx: number, gz: number) => {
    if (!atEncounter) {
      beforeEncounter.copy(camera.position).sub(controls.target);
      if (overview || returning) beforeEncounter.setLength(storedDistance);
    }
    setOverview(false);
    returning = false;
    controls.maxDistance = MAX_DISTANCE;
    goTo(homeTier, gx, gz, null);
    atEncounter = kind;
    cine.on = true;
    cine.follow = false;
    cine.holdUntil = time + 2.2;
    options.onSelect({ kind });
    playUiSound("action");
  };
  const visitGrove = (enter = false) => {
    if (!grove || dressing || farewell || mode === "jump" || mode === "charge") return;
    const inside = enter && options.groveOpen;
    focusEncounter("grove", grove.x + (inside ? 0 : 1.32), grove.z + (inside ? 0 : 0.38));
    cine.target.set(grove.x, grove.y + (inside ? 0.86 : 0.55), grove.z);
    cine.offset.set(0, inside ? 1.45 : 2.45, (aspectOf() < 0.9 ? 8 : 5.3) * (inside ? 0.72 : 1));
    grove.greet();
  };
  const visitBrook = () => {
    if (!brook || dressing || farewell) return;
    const approaching = atEncounter !== "brook";
    if (approaching) {
      focusEncounter("brook", brook.x - 2.45, brook.z + 0.7);
      cine.target.set(brook.x, brook.y, brook.z);
      cine.offset.set(0, 5, aspectOf() < 0.9 ? 10.5 : 6);
    }
    brook.greet(approaching);
  };
  const leaveEncounter = () => {
    if (!atEncounter) return;
    atEncounter = null;
    if (dressing || overview) return;
    cine.follow = true;
    cine.offset.copy(beforeEncounter);
    cine.holdUntil = time + 1.4;
  };
  const handlePick = (info: PickInfo) => {
    if (info.kind === "grove") { visitGrove(); return; }
    if (info.kind === "brook") { visitBrook(); return; }
    if (atEncounter) options.onSelect(null);
    if (info.kind === "stone") tapStone(info.step);
    else if (info.kind === "pad") tapPad(info.tier);
    else if (info.kind === "gate") tapGate();
    else if (info.kind === "beacon") { playUiSound("action"); options.onBeacon?.(); }
    else if (info.kind === "chest") tapChest(info.tier);
    else if (info.kind === "slime" && slimes.taskOf(info.id)) {
      const at = steps.findIndex((step) => step.id === slimes.taskOf(info.id));
      if (at >= 0) tapStone(at);
    } else if (info.kind === "slime") {
      slimes.poke(info.id);
      playUiSound("action");
      const at = slimes.position(info.id);
      if (at && mode === "idle") yawTarget = Math.atan2(at.x - x, at.z - z);
      waveNow();
    } else if (info.kind === "item") tapItem(info.id);
    else if (info.kind === "nova") options.onNova();
    else if (info.kind === "hero") { waveNow(); playUiSound("action"); }
  };

  const raycaster = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  const handleTap = (clientX: number, clientY: number) => {
    if (farewell) return;
    if (dressing) { waveNow(); playUiSound("action"); return; }
    const rect = renderer.domElement.getBoundingClientRect();
    ndc.set(((clientX - rect.left) / rect.width) * 2 - 1, -((clientY - rect.top) / rect.height) * 2 + 1);
    raycaster.setFromCamera(ndc, camera);
    const hitPick = raycaster.intersectObjects(pickables, false)[0];
    const hitGround = raycaster.intersectObjects(grounds, false)[0];
    if (hitPick && (!hitGround || hitPick.distance <= hitGround.distance + 0.8)) {
      const info = pickOf(hitPick.object);
      if (info) { handlePick(info); return; }
    }
    if (hitGround) {
      const groundTier = Number(hitGround.object.userData.tier ?? 0);
      const shroom = shroomNear(groundTier, hitGround.point.x, hitGround.point.z, 0.75);
      if (shroom) { goTo(shroom.tier, shroom.x, shroom.z, { item: shroom.id }); return; }
      const clamped = clampWalk(layout, groundTier, hitGround.point.x, hitGround.point.z);
      // Keep the goal out of trees and rocks: the same push-out the walk uses, on that terrace.
      let gx = clamped.x;
      let gz = clamped.z;
      for (const circle of kit.blockers[groundTier]) {
        const d = Math.hypot(gx - circle.x, gz - circle.z);
        const min = circle.r + HERO_R + 0.05;
        if (d < min) {
          const k = min / (d || 0.001);
          gx = circle.x + (gx - circle.x) * k;
          gz = circle.z + (gz - circle.z) * k;
        }
      }
      const again = clampWalk(layout, groundTier, gx, gz);
      goTo(groundTier, again.x, again.z, null);
      return;
    }
    options.onSelect(null);
  };

  let down: { x: number; y: number; t: number } | null = null;
  const onDown = (event: PointerEvent) => { down = { x: event.clientX, y: event.clientY, t: performance.now() }; };
  const onUp = (event: PointerEvent) => {
    if (!down) return;
    const travelled = Math.hypot(event.clientX - down.x, event.clientY - down.y);
    const quick = performance.now() - down.t < 450;
    down = null;
    if (travelled > 8 || !quick) return;
    handleTap(event.clientX, event.clientY);
  };
  renderer.domElement.addEventListener("pointerdown", onDown);
  renderer.domElement.addEventListener("pointerup", onUp);

  // The first trip: over the stones done since the last visit and up the platforms that woke up, to where the hero belongs.
  const arrivalAfter = (): After => (currentIndex >= 0 ? { step: currentIndex } : null);
  const startFarewell = () => {
    const route = planRoute(layout, ready, here(), { tier: summitTier, x: layout.gateStand.x, z: layout.gateStand.z });
    legs = route.legs;
    after = { gate: true };
    startNext();
  };
  const startTimer = window.setTimeout(() => {
    if (farewell) {
      startFarewell();
      return;
    }
    if (atEncounter) return;
    if (news) options.onNews?.(news);
    if (touring) {
      const stops: TourStop[] = fresh.map((index) => ({ tier: layout.stepTier[index], x: layout.stepSpot[index].x, z: layout.stepSpot[index].z, step: index }));
      const home = homeSpot();
      stops.push({ tier: homeTier, x: home.x, z: home.z, ...(currentIndex >= 0 ? { step: currentIndex } : {}) });
      legs = planTour(layout, ready, { tier, x, z }, stops);
      after = arrivalAfter();
      startNext();
    } else {
      after = arrivalAfter();
      onIdle();
    }
  }, touring ? 900 : 450);

  // Overview: the whole mountain at once.
  let overview = false;
  let returning = false;
  let storedDistance = 0;
  const mountain = new THREE.Vector3(0, (layout.tiers[0].tier.y + layout.tiers[summitTier].tier.y) / 2 - 1, layout.tiers[Math.floor(summitTier / 2)].tier.cz);
  const setOverview = (on: boolean) => {
    if (on === overview) return;
    overview = on;
    if (on) {
      storedDistance = camera.position.distanceTo(controls.target);
      controls.maxDistance = overviewDistance * 1.5;
    } else returning = true;
  };

  // A trail that waits (hidden while the person is on Nova or the task list) has no size: it stops drawing until it is shown.
  const hiddenLayout = () => host.clientWidth === 0 || host.clientHeight === 0;
  const onResize = () => {
    if (!hiddenLayout()) {
      const aspect = aspectOf();
      camera.aspect = aspect;
      camera.fov = aspect < 0.9 ? 58 : 48;
      camera.updateProjectionMatrix();
      renderer.setSize(host.clientWidth, host.clientHeight);
    }
    loop.sync();
  };
  const resizeObserver = typeof ResizeObserver !== "undefined" ? new ResizeObserver(onResize) : null;
  resizeObserver?.observe(host);
  window.addEventListener("resize", onResize);

  const onLost = (event: Event) => { event.preventDefault(); loop.dispose(); options.onFatal(); };
  renderer.domElement.addEventListener("webglcontextlost", onLost);

  trackProductEvent(farewell ? "trail_farewell_started" : "trail_scene_opened", farewell ? { level: options.level, tiers: layout.count } : { done: doneCount, total: count, tiers: layout.count, level: options.level, quality: quality.tier });

  // The loop.
  let time = 0;
  let firstFrame = true;
  const cameraTarget = new THREE.Vector3();
  const tmp = new THREE.Vector3();
  const fog = scene.fog instanceof THREE.Fog ? scene.fog : null;
  let fogScale = 1;

  const tick = (dt: number, elapsed: number) => {
    time = elapsed;
    for (const pad of pads) if (pad !== chargingPad) pad.charge = Math.max(0, pad.charge - dt * 2.5);

    if (finale) {
      finale.t += dt;
      if (finale.stage === "approach" && finale.t > 0.5) {
        finale = { stage: "unlock", t: 0 };
        gateCtl.unlock();
        playUiSound("reward");
        bursts.emit(gateLight, "#ffd66b", 52, 1.4);
      } else if (finale.stage === "unlock" && finale.t > GATE_UNLOCK_SECONDS + 0.2) {
        finale = { stage: "cheer", t: 0 };
        waveNow();
        playUiSound("chestOpen");
        bursts.emit(gateLight, "#ffffff", 34, 1.1);
      } else if (finale.stage === "cheer" && finale.t > 1.0) {
        finale = { stage: "enter", t: 0 };
        mode = "enter";
      } else if (finale.stage === "done" && finale.t > 0.5 && !farewellDone) {
        farewellDone = true;
        farewell?.onDone();
      }
    }

    if (mode === "walk" && leg?.kind === "walk") {
      const dx = leg.x - x;
      const dz = leg.z - z;
      const dist = Math.hypot(dx, dz);
      if (dist < 0.08) finishWalk();
      else {
        const step = Math.min(dist, speed * dt);
        const next = pushOut(x + (dx / dist) * step, z + (dz / dist) * step);
        const travelled = Math.hypot(next.x - x, next.z - z);
        stall = travelled < step * 0.3 ? stall + dt : 0;
        x = next.x;
        z = next.z;
        yawTarget = Math.atan2(dx, dz);
        dustTimer -= dt;
        if (dustTimer <= 0 && !reduced) {
          dustTimer = 0.17;
          bursts.emit(tmp.set(x - Math.sin(yawTarget) * 0.12, y, z - Math.cos(yawTarget) * 0.12), "#e9e2c4", 2, 0.22);
        }
        const onStone = layout.tiers[tier].steps.find((_, j) => Math.hypot(layout.tiers[tier].stones[j].x - x, layout.tiers[tier].stones[j].z - z) < 0.55);
        if (onStone !== undefined) {
          if (lastStone !== onStone) { lastStone = onStone; touchStone(onStone); }
        } else lastStone = -1;
        if (stall > 0.45) finishWalk();
      }
      y = groundY(tier, x, z);
    } else if (mode === "charge" && leg?.kind === "launch") {
      chargeT += dt;
      const k = clamp01(chargeT / CHARGE);
      if (chargingPad) chargingPad.charge = k;
      crouchAmount = k;
      yawTarget = Math.PI;
      y = groundY(tier, x, z);
      if (chargeT >= CHARGE) {
        const target = launchLanding(layout, leg.to);
        const toY = layout.tiers[leg.to].tier.y;
        jump.from.set(x, y, z);
        jump.to.set(target.x, toY, target.z);
        jump.toTier = leg.to;
        jump.t = 0;
        jump.dur = (reduced ? 0.7 : 1.05) + Math.abs(toY - y) * 0.1;
        jump.arc = 1.5 + Math.max(0, toY - y) * 0.35;
        mode = "jump";
        crouchAmount = 0;
        trackProductEvent("trail_platform_used", { dir: "up" });
        playUiSound("correct");
        bursts.emit(new THREE.Vector3(x, y, z), "#ffd66b", 34, 1.1);
      }
    } else if (mode === "jump") {
      jump.t += dt / jump.dur;
      const k = Math.min(1, jump.t);
      const e = smooth(k);
      x = lerp(jump.from.x, jump.to.x, e);
      z = lerp(jump.from.z, jump.to.z, e);
      y = lerp(jump.from.y, jump.to.y, e) + Math.sin(Math.PI * k) * jump.arc;
      yawTarget = Math.atan2(jump.to.x - jump.from.x, jump.to.z - jump.from.z);
      jumpAmount = Math.sin(Math.PI * k);
      if (k >= 1) {
        tier = jump.toTier;
        y = groundY(tier, x, z);
        chargingPad = null;
        jumpAmount = 0;
        bursts.emit(new THREE.Vector3(x, y, z), "#ffffff", 22, 0.8);
        playUiSound("action");
        options.onTier(tier);
        startNext();
      }
    } else if (mode === "enter") {
      // Up the marble steps and into the doorway; behind the veil of light the hero is gone.
      z -= ENTER_SPEED * dt;
      x += (layout.gate.x - x) * Math.min(1, dt * 6);
      const local = z - layout.gate.z;
      y += (layout.gate.y + stairHeight(local) - y) * Math.min(1, dt * 16);
      yawTarget = Math.PI;
      hero.group.scale.setScalar(local < 0.2 ? Math.max(0.8, 1 + (local - 0.2) * 0.12) : 1);
      dustTimer -= dt;
      if (dustTimer <= 0) {
        dustTimer = 0.2;
        bursts.emit(tmp.set(x, y, z), "#fff3cf", 3, 0.3);
      }
      if (local < -1.3 && finale?.stage === "enter") {
        finale = { stage: "done", t: 0 };
        mode = "idle";
        hero.group.visible = false;
        playUiSound("action");
        bursts.emit(tmp.set(layout.gate.x, layout.gate.y + 1.2, layout.gate.z - 0.4), "#fff3cf", 46, 1.3);
      }
    } else {
      y = groundY(tier, x, z);
      idleTime += dt;
      if (finale) yawTarget = finale.stage === "cheer" ? Math.atan2(camera.position.x - x, camera.position.z - z) : Math.PI;
      else {
        if (idleTime > 8 + (Math.sin(time) + 1) * 2 && waveT <= 0) waveNow();
        if (waveT <= 0 && !down) yawTarget = Math.atan2(camera.position.x - x, camera.position.z - z);
      }
    }
    if (mode !== "jump") jumpAmount = 0;
    if (mode !== "charge") crouchAmount = Math.max(0, crouchAmount - dt * 6);

    yaw = turnTo(yaw, yawTarget, dt * (mode === "walk" ? 14 : 8));
    walkBlend += ((mode === "walk" || mode === "enter" ? 1 : 0) - walkBlend) * Math.min(1, dt * 10);
    waveT = Math.max(0, waveT - dt);
    const waveElapsed = 1.6 - waveT;
    const waveAmount = waveT > 0 ? smooth(clamp01(Math.min(waveT, waveElapsed) / 0.25)) : 0;
    hero.group.position.set(x, y, z);
    hero.group.rotation.y = yaw;
    hero.animate(dt, time, { walk: walkBlend, jump: jumpAmount, crouch: crouchAmount, wave: waveAmount, lift: Math.max(0, y - groundY(tier, x, z)) });
    frameInfo.hero.set(x, y, z);
    frameInfo.heroTier = tier;
    mystery.update(frameInfo.hero, time, (at, tag) => {
      bursts.emit(tmp.copy(at).setY(at.y + 0.7), "#cfe3ff", 10, 0.5);
      if (tag) options.onMeet?.(tag);
    });
    checkPickups();
    updatePickups(dt, time);
    updateFishing(dt, time);

    // The camera keeps the angle the person gave it and follows the hero (or shows the whole mountain).
    updateLook();
    cameraTarget.copy(cine.on ? (cine.follow ? (dressing ? dressFocus() : focusOf()) : cine.target) : overview ? mountain : focusOf());
    controls.target.lerp(cameraTarget, 1 - Math.exp(-dt * (cine.on ? 2.2 : overview ? 2.4 : 3.2)));
    camera.position.add(tmp.copy(controls.target).sub(previousTarget));
    previousTarget.copy(controls.target);
    if (cine.on && time < cine.holdUntil) {
      // The farewell: the camera goes to the front of the gate and looks at the doorway from a little above. The backpack:
      // it comes close to the hero (and, when the backpack closes, goes back to where it was).
      const offset = tmp.copy(camera.position).sub(controls.target);
      offset.lerp(cine.offset, 1 - Math.exp(-dt * 1.8));
      camera.position.copy(controls.target).add(offset);
    } else if (cine.on && cine.follow && !dressing) cine.on = false;
    if (overview || returning) {
      const wanted = overview ? overviewDistance : storedDistance;
      const offset = tmp.copy(camera.position).sub(controls.target);
      const length = offset.length();
      const next = lerp(length, wanted, 1 - Math.exp(-dt * 2.4));
      offset.setLength(next);
      camera.position.copy(controls.target).add(offset);
      if (!overview && Math.abs(next - wanted) < 0.1) { returning = false; controls.maxDistance = MAX_DISTANCE; }
    }
    controls.update();
    // The fog thins out while the whole mountain is in view.
    if (fog && wide > 1) {
      fogScale += ((overview ? wide : 1) - fogScale) * (1 - Math.exp(-dt * 2.4));
      fog.near = 40 * fogScale;
      fog.far = 190 * fogScale;
    }

    for (const update of kit.updaters) update(dt, time, frameInfo);
    renderer.render(scene, camera);
    if (firstFrame) {
      firstFrame = false;
      options.onReady();
    }
  };

  function finishWalk() {
    if (leg?.kind === "walk" && leg.step !== undefined) touchStone(leg.step);
    startNext();
  }
  // Too slow even at the lowest resolution: the real shadows go (the blob under the hero stays), once per opening.
  let slowAtFloor = 0;
  let shadowsOff = !quality.shadowMap;
  const governor = resolutionGovernor(renderer.getPixelRatio(), (ratio) => renderer.setPixelRatio(ratio));
  let frames = 0;
  let spent = 0;
  // The phone remembers a clean run (or a rough one) for the next opening: a «mid» phone that was smooth gets the richer look.
  const ceiling = renderer.getPixelRatio();
  let smoothRun = 0;
  let warmup = 0;
  let perfWritten = false;
  const rememberPerf = (smooth: boolean) => {
    perfWritten = true;
    try { window.localStorage.setItem(TRAIL_PERF_KEY, JSON.stringify({ smooth, at: Date.now() })); } catch { /* private mode */ }
  };
  const sample = (interval: number) => {
    governor(interval);
    if (shadowsOff || interval <= 0 || interval > 250) { frames = 0; spent = 0; return; }
    frames += 1;
    spent += interval;
    if (spent < 2000) return;
    const mean = spent / frames;
    frames = 0;
    spent = 0;
    warmup += 1;
    if (!perfWritten && warmup > 2) {
      const judged = judgeWindow(mean, renderer.getPixelRatio() >= ceiling, smoothRun);
      smoothRun = judged.run;
      if (judged.verdict) rememberPerf(judged.verdict === "smooth");
    }
    slowAtFloor = mean > 45 && renderer.getPixelRatio() <= 1 ? slowAtFloor + 1 : 0;
    if (slowAtFloor >= 2) {
      shadowsOff = true;
      renderer.shadowMap.enabled = false;
      scene.traverse((child) => { const light = child as THREE.DirectionalLight; if (light.isDirectionalLight) light.castShadow = false; });
      scene.traverse((child) => { const mesh = child as THREE.Mesh; if (mesh.isMesh) { const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material]; materials.forEach((material) => { material.needsUpdate = true; }); } });
      trackProductEvent("trail_shadows_off", { tier: quality.tier });
    }
  };
  const loop = startWorldLoop(host, tick, { sample });

  return {
    goToCurrent,
    visitGrove,
    visitBrook,
    leaveEncounter,
    setOverview,
    markTaken: (index) => stones.markTaken(index),
    setHearts: (taskId, left) => slimes.setLeft(taskId, left),
    equip,
    setDressing,
    setTraveler,
    dispose() {
      gone = true;
      // Something on its way to the backpack when the scene closes is still found.
      for (const pickup of pickups) {
        if (pickup.state === "rise" || pickup.state === "fly") {
          pickup.state = "done";
          options.onFound(pickup.find);
        }
      }
      loop.dispose();
      window.clearTimeout(startTimer);
      window.removeEventListener("resize", onResize);
      resizeObserver?.disconnect();
      renderer.domElement.removeEventListener("pointerdown", onDown);
      renderer.domElement.removeEventListener("pointerup", onUp);
      renderer.domElement.removeEventListener("webglcontextlost", onLost);
      controls.dispose();
      disposeScene(scene, blob ? [blob] : []);
      renderer.dispose();
      renderer.forceContextLoss();
      renderer.domElement.remove();
    }
  };
}
