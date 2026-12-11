import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { coreSceneQuality } from "@/lib/coreScene";
import { trackProductEvent } from "@/lib/productAnalytics";
import {
  HERO_R, TRAIL_SEEN_KEY, clampWalk, launchLanding, padAt, planIntro, planRoute, tierDoneFlags, trailColor, trailHeroIndex, trailHeroStart, trailLayout, trailMaxTier,
  type Leg, type TrailStep
} from "@/lib/trailScene";
import { playUiSound } from "@/lib/ui/sound";
import { buildAmbient, buildBirds, buildButterflies, buildHero, buildNova, buildSlimes, turnTo, type Look } from "./trailActors";
import { buildBursts, buildChests, buildGate, buildMarker, buildPads, buildStones, pickOf, type GateOptions, type PickInfo } from "./trailProps";
import * as textures from "./trailTextures";
import { buildBanners, buildCamp, buildFlora, buildLights, buildPaths, buildPond, buildSky, buildTerrain, createKit, disposeScene, trailQuality, type FrameInfo } from "./trailWorld";

export type TrailSelection =
  | { kind: "stone"; index: number }
  | { kind: "gate" }
  | { kind: "pad"; tier: number; left: number }
  | { kind: "chest" }
  | { kind: "decor" }
  | null;

export type TrailEngineOptions = {
  host: HTMLElement;
  steps: TrailStep[];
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
};

export type TrailEngine = { dispose: () => void; goToCurrent: () => void; setOverview: (on: boolean) => void };

const SPEED = 3.4;
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const clamp01 = (value: number) => Math.max(0, Math.min(1, value));
const smooth = (value: number) => value * value * (3 - 2 * value);

type After = { step?: number; chest?: number; gate?: boolean; blocked?: number | null } | null;

/**
 * «Тропа роста» engine: builds the terraced mountain, runs the hero (free walking on a terrace, platforms between
 * terraces), the camera and the taps. The scene never pays anything: it only shows real progress.
 */
export function startTrailEngine(options: TrailEngineOptions): TrailEngine | null {
  const { host, steps, look, userId, chestOpenable, gate } = options;
  const count = steps.length;
  const reduced = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
  const nav = navigator as unknown as { deviceMemory?: number; connection?: { saveData?: boolean } };
  const base = coreSceneQuality({ cores: navigator.hardwareConcurrency ?? 4, memory: nav.deviceMemory ?? 4, saveData: Boolean(nav.connection?.saveData), reduced, width: window.innerWidth });
  const forced = process.env.NODE_ENV !== "production" ? new URLSearchParams(window.location.search).get("q") : null;
  const tierName = forced === "low" || forced === "mid" || forced === "high" ? forced : base.tier;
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
  const layout = trailLayout(count);
  const kit = createKit(scene, quality, layout);
  const anisotropy = Math.min(renderer.capabilities.getMaxAnisotropy(), quality.tier === "high" ? 8 : 4);

  // The world.
  const grounds = buildTerrain(kit, anisotropy);
  buildPaths(kit, anisotropy);
  buildFlora(kit, anisotropy);
  buildCamp(kit);
  buildPond(kit);
  buildBanners(kit);
  buildSky(kit);
  buildLights(kit);

  // The stage: stones, platforms, gate, chests.
  const done = tierDoneFlags(steps, layout);
  const heroIndex = trailHeroIndex(steps);
  const currentIndex = steps.findIndex((step) => step.state === "current");
  const allDone = currentIndex < 0;
  const doneCount = steps.filter((step) => step.state === "done").length;
  const summitTier = layout.tiers.length - 1;
  const pickables: THREE.Object3D[] = [];
  const bursts = buildBursts(kit);
  const marker = buildMarker(kit);

  const seenKey = `${TRAIL_SEEN_KEY}:${userId ?? "guest"}`;
  let seen: number | null = null;
  try {
    const raw = window.localStorage.getItem(seenKey);
    seen = raw === null ? null : Number(raw);
  } catch { /* storage off */ }
  const standing = trailHeroStart(seen, heroIndex);
  let seenMax = seen !== null && Number.isFinite(seen) ? Math.max(seen, standing) : standing;
  const writeSeen = () => { try { window.localStorage.setItem(seenKey, String(seenMax)); } catch { /* storage off */ } };
  if (seen === null || standing > seen) writeSeen();
  const saveSeen = (step: number) => { if (step > seenMax) { seenMax = step; writeSeen(); } };

  const stones = buildStones(kit, steps, steps.map((_, index) => index <= standing), pickables);
  const pads = buildPads(kit, done, pickables);
  buildGate(kit, gate, pickables);
  const maxTier = trailMaxTier(steps, layout);
  const chests = buildChests(kit, chestOpenable ? Math.min(maxTier, layout.count - 1) : null, pickables, bursts);

  // The living things.
  const blob = quality.shadowMap === 0 ? textures.blobTexture() : null;
  const hero = buildHero(look, blob);
  scene.add(hero.group);
  pickables.push(hero.hit);
  buildNova(kit, pickables, "/nova-fox-robot.webp");
  const slimes = buildSlimes(kit, pickables, bursts, blob);
  buildBirds(kit);
  buildButterflies(kit);
  buildAmbient(kit);

  // Where the hero is.
  let tier = layout.stepTier[standing] ?? 0;
  let x = layout.stepSpot[standing]?.x ?? 0;
  let z = layout.stepSpot[standing]?.z ?? 0;
  if (allDone && standing >= count - 1) {
    tier = summitTier;
    x = layout.gateStand.x;
    z = layout.gateStand.z;
  }
  const groundY = (t: number, px: number, pz: number): number => {
    const l = layout.tiers[t];
    let bump = 0;
    for (const spot of l.stones) bump = Math.max(bump, 0.17 * smooth(clamp01((0.8 - Math.hypot(spot.x - px, spot.z - pz)) / 0.25)));
    for (const spot of [l.padUp, l.padDown]) if (spot) bump = Math.max(bump, 0.14 * smooth(clamp01((1.0 - Math.hypot(spot.x - px, spot.z - pz)) / 0.25)));
    return l.tier.y + bump;
  };
  let y = groundY(tier, x, z);
  let yaw = 0;
  let yawTarget = 0;
  options.onTier(tier);

  // Camera.
  const aspectOf = () => host.clientWidth / Math.max(1, host.clientHeight);
  const camera = new THREE.PerspectiveCamera(aspectOf() < 0.9 ? 58 : 48, aspectOf(), 0.3, 360);
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;
  controls.dampingFactor = 0.09;
  controls.enablePan = false;
  controls.rotateSpeed = 0.7;
  controls.minDistance = 4.5;
  controls.maxDistance = 26;
  controls.minPolarAngle = 0.35;
  controls.maxPolarAngle = 1.38;
  controls.minAzimuthAngle = -1.25;
  controls.maxAzimuthAngle = 1.25;
  const heroFocus = new THREE.Vector3();
  const focusOf = () => heroFocus.set(x, y + 1.1, z - 3);
  controls.target.copy(focusOf());
  camera.position.set(x + 1.3, y + (aspectOf() < 0.9 ? 8.8 : 7), z + (aspectOf() < 0.9 ? 13.2 : 11));
  controls.update();
  const previousTarget = controls.target.clone();
  const frameInfo: FrameInfo = { camera, hero: new THREE.Vector3(x, y, z), heroTier: tier };

  // What the hero is doing.
  type Mode = "idle" | "walk" | "charge" | "jump";
  let mode: Mode = "idle";
  let legs: Leg[] = [];
  let leg: Leg | null = null;
  let after: After = null;
  let stall = 0;
  let chargeT = 0;
  let chargingPad: (typeof pads)[number] | null = null;
  const CHARGE = reduced ? 0.35 : 0.8;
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
      camera,
      controls,
      state: () => ({ tier, x, y, z, mode, legs: legs.length }),
      slimePos: (id: number) => slimes.position(id),
      project: (px: number, py: number, pz: number) => {
        point.set(px, py, pz).project(camera);
        const rect = renderer.domElement.getBoundingClientRect();
        return { x: (point.x * 0.5 + 0.5) * rect.width + rect.left, y: (-point.y * 0.5 + 0.5) * rect.height + rect.top };
      }
    };
  }

  const waveNow = () => { waveT = 1.6; idleTime = 0; };
  const here = () => ({ tier, x, z });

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
    } else {
      const { from, to } = leg;
      mode = "charge";
      chargeT = 0;
      chargingPad = pads.find((pad) => pad.tier === from && pad.kind === (to > from ? "up" : "down")) ?? null;
    }
  };

  const touchStone = (step: number) => {
    const info = steps[step];
    if (!info || info.state === "ahead") return;
    const first = !stones.isLit(step);
    stones.light(step);
    const spot = layout.stepSpot[step];
    bursts.emit(new THREE.Vector3(spot.x, layout.tiers[layout.stepTier[step]].tier.y + 0.2, spot.z), trailColor(step, count), first ? 30 : 10, first ? 1 : 0.5);
    playUiSound("action");
    saveSeen(step);
  };

  const askPad = (tierIndex: number) => {
    const left = layout.tiers[tierIndex].steps.filter((step) => steps[step]?.state !== "done").length;
    options.onSelect({ kind: "pad", tier: tierIndex, left });
  };

  function onIdle() {
    const arrival = after;
    after = null;
    if (arrival?.step !== undefined) {
      touchStone(arrival.step);
      options.onSelect({ kind: "stone", index: arrival.step });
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
        if (!decorNoted) {
          decorNoted = true;
          options.onSelect({ kind: "decor" });
        }
      }
      return;
    }
    // Standing on a platform: a ready one lifts you, a sleeping one says why.
    const l = layout.tiers[tier];
    const kind = padAt(l, x, z);
    if (kind === "up") {
      if (done[tier]) {
        legs.push({ kind: "launch", from: tier, to: tier + 1 });
        startNext();
      } else askPad(tier);
    } else if (kind === "down") {
      legs.push({ kind: "launch", from: tier, to: tier - 1 });
      startNext();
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
    const route = planRoute(layout, done, here(), { tier: goalTier, x: gx, z: gz });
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
    else tapGate();
  };

  function tapGate() {
    options.onSelect({ kind: "gate" });
    if (allDone) goTo(summitTier, layout.gateStand.x, layout.gateStand.z, { gate: true });
  }

  const tapPad = (padTier: number, kind: "up" | "down") => {
    const l = layout.tiers[padTier];
    const spot = kind === "up" ? l.padUp : l.padDown;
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

  const handlePick = (info: PickInfo) => {
    if (info.kind === "stone") tapStone(info.step);
    else if (info.kind === "pad") tapPad(info.tier, info.pad);
    else if (info.kind === "gate") tapGate();
    else if (info.kind === "chest") tapChest(info.tier);
    else if (info.kind === "slime") {
      slimes.poke(info.id);
      playUiSound("action");
      const at = slimes.position(info.id);
      if (at && mode === "idle") yawTarget = Math.atan2(at.x - x, at.z - z);
      waveNow();
    } else if (info.kind === "nova") options.onNova();
    else if (info.kind === "hero") { waveNow(); playUiSound("action"); }
  };

  const raycaster = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  const handleTap = (clientX: number, clientY: number) => {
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

  // The first trip: over the steps done since the last visit, or on to the gate when everything is done.
  const startTimer = window.setTimeout(() => {
    if (standing < heroIndex) {
      legs = planIntro(layout, done, standing, heroIndex);
      after = { step: heroIndex };
      if (allDone) {
        const last = layout.stepSpot[count - 1];
        legs.push(...planRoute(layout, done, { tier: layout.stepTier[count - 1], x: last.x, z: last.z }, { tier: summitTier, x: layout.gateStand.x, z: layout.gateStand.z }).legs);
        after = { gate: true };
      }
      startNext();
    } else if (allDone) {
      after = { gate: true };
      onIdle();
    } else {
      after = { step: heroIndex };
      onIdle();
    }
  }, standing < heroIndex ? 900 : 450);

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
      controls.maxDistance = 70;
    } else returning = true;
  };

  const onResize = () => {
    const aspect = aspectOf();
    camera.aspect = aspect;
    camera.fov = aspect < 0.9 ? 58 : 48;
    camera.updateProjectionMatrix();
    renderer.setSize(host.clientWidth, host.clientHeight);
  };
  const resizeObserver = typeof ResizeObserver !== "undefined" ? new ResizeObserver(onResize) : null;
  resizeObserver?.observe(host);
  window.addEventListener("resize", onResize);

  const onLost = (event: Event) => { event.preventDefault(); running = false; options.onFatal(); };
  renderer.domElement.addEventListener("webglcontextlost", onLost);

  trackProductEvent("trail_scene_opened", { done: doneCount, total: count, tiers: layout.count, quality: quality.tier });

  // The loop.
  let frameId = 0;
  let last = performance.now();
  let time = 0;
  let running = true;
  let firstFrame = true;
  const cameraTarget = new THREE.Vector3();
  const tmp = new THREE.Vector3();

  const tick = () => {
    if (!running) return;
    frameId = requestAnimationFrame(tick);
    const now = performance.now();
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    time += dt;

    for (const pad of pads) if (pad !== chargingPad) pad.charge = Math.max(0, pad.charge - dt * 2.5);

    if (mode === "walk" && leg?.kind === "walk") {
      const dx = leg.x - x;
      const dz = leg.z - z;
      const dist = Math.hypot(dx, dz);
      if (dist < 0.08) finishWalk();
      else {
        const step = Math.min(dist, SPEED * dt);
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
      yawTarget = leg.to > leg.from ? Math.PI : 0;
      y = groundY(tier, x, z);
      if (chargeT >= CHARGE) {
        const target = launchLanding(layout, leg.from, leg.to);
        const toY = layout.tiers[leg.to].tier.y;
        jump.from.set(x, y, z);
        jump.to.set(target.x, toY, target.z);
        jump.toTier = leg.to;
        jump.t = 0;
        jump.dur = (reduced ? 0.7 : 1.05) + Math.abs(toY - y) * 0.1;
        jump.arc = 1.5 + Math.max(0, toY - y) * 0.35;
        mode = "jump";
        crouchAmount = 0;
        trackProductEvent("trail_platform_used", { dir: leg.to > leg.from ? "up" : "down" });
        playUiSound("correct");
        bursts.emit(new THREE.Vector3(x, y, z), leg.to > leg.from ? "#ffd66b" : "#79c8ff", 34, 1.1);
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
    } else {
      y = groundY(tier, x, z);
      idleTime += dt;
      if (idleTime > 8 + (Math.sin(time) + 1) * 2 && waveT <= 0) waveNow();
      if (waveT <= 0 && !down) yawTarget = Math.atan2(camera.position.x - x, camera.position.z - z);
    }
    if (mode !== "jump") jumpAmount = 0;
    if (mode !== "charge") crouchAmount = Math.max(0, crouchAmount - dt * 6);

    yaw = turnTo(yaw, yawTarget, dt * (mode === "walk" ? 14 : 8));
    walkBlend += ((mode === "walk" ? 1 : 0) - walkBlend) * Math.min(1, dt * 10);
    waveT = Math.max(0, waveT - dt);
    const waveElapsed = 1.6 - waveT;
    const waveAmount = waveT > 0 ? smooth(clamp01(Math.min(waveT, waveElapsed) / 0.25)) : 0;
    hero.group.position.set(x, y, z);
    hero.group.rotation.y = yaw;
    hero.animate(dt, time, { walk: walkBlend, jump: jumpAmount, crouch: crouchAmount, wave: waveAmount, lift: Math.max(0, y - groundY(tier, x, z)) });
    frameInfo.hero.set(x, y, z);
    frameInfo.heroTier = tier;

    // The camera keeps the angle the person gave it and follows the hero (or shows the whole mountain).
    cameraTarget.copy(overview ? mountain : focusOf());
    controls.target.lerp(cameraTarget, 1 - Math.exp(-dt * (overview ? 2.4 : 3.2)));
    camera.position.add(tmp.copy(controls.target).sub(previousTarget));
    previousTarget.copy(controls.target);
    if (overview || returning) {
      const wanted = overview ? 46 : storedDistance;
      const offset = tmp.copy(camera.position).sub(controls.target);
      const length = offset.length();
      const next = lerp(length, wanted, 1 - Math.exp(-dt * 2.4));
      offset.setLength(next);
      camera.position.copy(controls.target).add(offset);
      if (!overview && Math.abs(next - wanted) < 0.1) { returning = false; controls.maxDistance = 26; }
    }
    controls.update();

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
  tick();

  const onVisibility = () => {
    if (document.hidden) {
      running = false;
      cancelAnimationFrame(frameId);
    } else if (!running) {
      running = true;
      last = performance.now();
      tick();
    }
  };
  document.addEventListener("visibilitychange", onVisibility);

  return {
    goToCurrent,
    setOverview,
    dispose() {
      running = false;
      cancelAnimationFrame(frameId);
      window.clearTimeout(startTimer);
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("resize", onResize);
      resizeObserver?.disconnect();
      renderer.domElement.removeEventListener("pointerdown", onDown);
      renderer.domElement.removeEventListener("pointerup", onUp);
      renderer.domElement.removeEventListener("webglcontextlost", onLost);
      controls.dispose();
      disposeScene(scene);
      blob?.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
      renderer.domElement.remove();
    }
  };
}
