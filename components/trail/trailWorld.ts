import { springWater } from "@/lib/world/water";
import { daylightFor, type Daylight } from "@/lib/trailDaylight";
import { skyLight } from "@/lib/world/skyLight";
import { grassField, pineGeometry } from "@/lib/world/vegetation";
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import {
  RISE, SHAPE_N, biomeFor, fbm, freeSpot, isFreeAt, mulberry32, tierEdgeZ, vnoise,
  type Biome, type Circle, type Spot, type SpotZone, type Tier, type TrailLayout
} from "@/lib/trailScene";
import * as textures from "./trailTextures";

const TAU = Math.PI * 2;

// ---------------------------------------------------------------------------------------------------------------------
// Kit: what every builder shares

export type TrailQuality = {
  tier: "low" | "mid" | "high";
  /** Multiplier for the number of decorations. */
  density: number;
  /** Shadow map size, 0 = no real shadows (blob shadows instead). */
  shadowMap: number;
  /** Segments around a terrace outline. */
  rim: number;
  birds: number;
  butterflies: number;
  islands: number;
  shafts: number;
  clouds: number;
  pixelRatio: number;
  reduced: boolean;
};

export function trailQuality(base: { tier: "low" | "mid" | "high"; pixelRatio: number }, reduced: boolean): TrailQuality {
  if (base.tier === "low") return { tier: "low", density: 0.4, shadowMap: 0, rim: 72, birds: 6, butterflies: 5, islands: 3, shafts: 0, clouds: 14, pixelRatio: base.pixelRatio, reduced };
  if (base.tier === "mid") return { tier: "mid", density: 0.75, shadowMap: 1024, rim: 104, birds: 12, butterflies: 10, islands: 5, shafts: 3, clouds: 28, pixelRatio: base.pixelRatio, reduced };
  return { tier: "high", density: 1, shadowMap: 2048, rim: 128, birds: 18, butterflies: 16, islands: 7, shafts: 5, clouds: 44, pixelRatio: base.pixelRatio, reduced };
}

export type FrameInfo = { camera: THREE.PerspectiveCamera; hero: THREE.Vector3; heroTier: number };
export type Updater = (dt: number, time: number, frame: FrameInfo) => void;

export type Kit = {
  scene: THREE.Scene;
  quality: TrailQuality;
  layout: TrailLayout;
  updaters: Updater[];
  /** Everything placed on each terrace, so decorations do not overlap. */
  avoid: Circle[][];
  /** The part of `avoid` the hero cannot walk through. */
  blockers: Circle[][];
  rngs: Array<() => number>;
  /** A tall mountain (a high level has many steps) is dressed more thinly, so the number of things stays about the same. */
  thin: number;
  /** The step the person's Core stands on: the living things (birds, butterflies, slimes) gather around it. */
  focus: number;
  /** The mushrooms of the decor (same order as the instances of `shroomMesh`): the hero can pick them. */
  shrooms: Array<{ tier: number; x: number; y: number; z: number; s: number; ry: number }>;
  shroomMesh: THREE.InstancedMesh | null;
  /** The pond, once built. */
  pond: Pond | null;
  /** Where lanterns hang: at night they glow like torches. */
  lamps: Array<{ x: number; y: number; z: number }>;
};

export function createKit(scene: THREE.Scene, quality: TrailQuality, layout: TrailLayout, focus = 0): Kit {
  return {
    scene,
    quality,
    layout,
    updaters: [],
    avoid: layout.tiers.map(() => []),
    blockers: layout.tiers.map(() => []),
    rngs: layout.tiers.map((_, index) => mulberry32(1000 + index * 77)),
    thin: Math.min(1, 12 / layout.tiers.length),
    focus,
    shrooms: [],
    shroomMesh: null,
    pond: null,
    lamps: []
  };
}

/** Up to `limit` terraces nearest the person's step (the summit only when asked), nearest first. */
export function nearTiers(kit: Kit, limit: number, withSummit = false): number[] {
  return kit.layout.tiers
    .map((l, index) => ({ index, summit: l.tier.summit }))
    .filter((item) => withSummit || !item.summit)
    .sort((a, b) => Math.abs(a.index - kit.focus) - Math.abs(b.index - kit.focus) || a.index - b.index)
    .slice(0, limit)
    .map((item) => item.index);
}

/** A free spot for something of radius r on a terrace, remembered so the next one keeps away. */
export function place(kit: Kit, tier: number, r: number, options: { zone?: SpotZone; block?: boolean; edge?: number; gap?: number } = {}): Spot | null {
  const spot = freeSpot(kit.layout, tier, kit.rngs[tier], { r, zone: options.zone, edge: options.edge, avoid: kit.avoid[tier], pathGap: options.gap });
  if (!spot) return null;
  const circle = { ...spot, r };
  kit.avoid[tier].push(circle);
  if (options.block) kit.blockers[tier].push(circle);
  return spot;
}

// ---------------------------------------------------------------------------------------------------------------------
// Geometry helpers

export function matrixAt(x: number, y: number, z: number, sx = 1, sy = sx, sz = sx, ry = 0, rx = 0, rz = 0): THREE.Matrix4 {
  return new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(sx, sy, sz));
}

/** A piece of a prefab: moved, coloured (with a little variation per face) and made non-indexed so pieces can be merged. */
export function part(geometry: THREE.BufferGeometry, color: THREE.ColorRepresentation, matrix?: THREE.Matrix4, vary = 0, seed = 1): THREE.BufferGeometry {
  let g = geometry.clone();
  if (matrix) g.applyMatrix4(matrix);
  if (g.index) g = g.toNonIndexed();
  const base = new THREE.Color(color);
  const count = g.attributes.position.count;
  const colors = new Float32Array(count * 3);
  const rand = mulberry32(seed);
  for (let i = 0; i < count; i += 3) {
    const k = 1 + (rand() - 0.5) * vary;
    for (let j = 0; j < 3 && i + j < count; j += 1) colors.set([base.r * k, base.g * k, base.b * k], (i + j) * 3);
  }
  g.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  return g;
}

export const merge = (parts: THREE.BufferGeometry[]): THREE.BufferGeometry => mergeGeometries(parts, false) ?? new THREE.BufferGeometry();

export type Item = { x: number; y: number; z: number; s?: number; sy?: number; ry?: number; tilt?: number; color?: THREE.ColorRepresentation };

export function makeInstanced(geometry: THREE.BufferGeometry, material: THREE.Material, items: Item[], options: { cast?: boolean; receive?: boolean } = {}): THREE.InstancedMesh | null {
  if (!items.length) return null;
  const mesh = new THREE.InstancedMesh(geometry, material, items.length);
  const color = new THREE.Color();
  items.forEach((item, index) => {
    const s = item.s ?? 1;
    mesh.setMatrixAt(index, matrixAt(item.x, item.y, item.z, s, item.sy ?? s, s, item.ry ?? 0, item.tilt ?? 0, 0));
    if (item.color !== undefined) mesh.setColorAt(index, color.set(item.color));
  });
  mesh.instanceMatrix.needsUpdate = true;
  if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  mesh.castShadow = options.cast ?? false;
  mesh.receiveShadow = options.receive ?? true;
  return mesh;
}

export { disposeScene } from "@/lib/world/resources";

// ---------------------------------------------------------------------------------------------------------------------
// Terraces

function outlinePoint(tier: Tier, theta: number): { x: number; z: number } {
  const c = Math.cos(theta);
  const s = Math.sin(theta);
  const e = 2 / SHAPE_N;
  return { x: tier.a * Math.sign(c) * Math.pow(Math.abs(c), e), z: tier.b * Math.sign(s) * Math.pow(Math.abs(s), e) };
}

const clamp01 = (value: number) => Math.max(0, Math.min(1, value));

/**
 * One terrace: a flat grassy top, a rounded lip with moss and a rock wall that goes down (the lowest one tapers into
 * the underside of a floating island). Vertex colours give the grass and rock colours; the top has a detail texture.
 */
export function buildTierGeometry(tier: Tier, biome: Biome, quality: TrailQuality): THREE.BufferGeometry {
  const N = quality.rim;
  const grass = new THREE.Color(biome.grass);
  const dry = new THREE.Color(biome.grassDry);
  const rock = new THREE.Color(biome.rock);
  const dark = new THREE.Color(biome.rockDark);
  type Ring = { f: number; y: number; amp: number; moss: number; wall: boolean };
  const rings: Ring[] = [0, 0.3, 0.58, 0.8, 0.92, 0.985, 1].map((f) => ({ f, y: tier.y, amp: 0, moss: 1, wall: false }));
  rings.push({ f: 1.015, y: tier.y - 0.14, amp: 0, moss: 1, wall: true });
  rings.push({ f: 1.025, y: tier.y - 0.6, amp: 0.14, moss: 0.65, wall: true });
  rings.push({ f: 1.03, y: tier.y - 1.3, amp: 0.26, moss: 0.12, wall: true });
  if (tier.index === 0) {
    ([[1.02, -2.6, 0.34], [0.98, -4.6, 0.45], [0.86, -6.8, 0.55], [0.66, -9, 0.6], [0.38, -11, 0.6], [0.1, -12.6, 0.4], [0, -13.2, 0]] as const).forEach(([f, y, amp]) => rings.push({ f, y, amp, moss: 0, wall: true }));
  } else {
    rings.push({ f: 1.025, y: tier.y - 2.5, amp: 0.3, moss: 0, wall: true });
    rings.push({ f: 1.02, y: tier.y - 4.6, amp: 0.3, moss: 0, wall: true });
  }

  const position: number[] = [];
  const color: number[] = [];
  const uv: number[] = [];
  const tmp = new THREE.Color();
  for (const ring of rings) {
    for (let i = 0; i <= N; i += 1) {
      const o = outlinePoint(tier, (i / N) * TAU);
      const len = Math.hypot(o.x, o.z) || 1;
      let x = tier.cx + ring.f * o.x;
      let z = tier.cz + ring.f * o.z;
      let y = ring.y;
      if (ring.amp > 0) {
        const n = fbm(x * 0.42 + tier.index * 9.1, y * 0.5, z * 0.42, 3);
        const d = (n - 0.4) * ring.amp * 2.2;
        x += (o.x / len) * d;
        z += (o.z / len) * d;
        y += (vnoise(x * 0.9, y * 0.9, z * 0.9) - 0.5) * ring.amp * 0.5;
      }
      position.push(x, y, z);
      if (!ring.wall) {
        const edge = clamp01((ring.f - 0.78) / 0.22);
        const n = fbm(x * 0.2, 3.1, z * 0.2, 3);
        tmp.copy(grass).lerp(dry, clamp01(edge * 0.7 + (n - 0.42) * 0.9));
        // Cool shade along the base of the next cliff, sunny on the outer edge.
        const shade = clamp01((tier.front - z - 3.9) / 2.5);
        tmp.multiplyScalar((0.89 + 0.29 * vnoise(x * 0.55, 1.7, z * 0.55)) * (1 - (tier.summit ? 0 : shade * 0.42)));
        uv.push(x * 0.1, z * 0.1);
      } else {
        const n = fbm(x * 0.5, y * 0.6, z * 0.5, 3);
        tmp.copy(rock).lerp(dark, clamp01(n * 1.3));
        tmp.multiplyScalar((0.86 + 0.14 * Math.sin(y * 4.2 + n * 6)) * (1 - Math.min(0.5, (tier.y - y) * 0.055)));
        if (ring.moss > 0) tmp.lerp(grass, ring.moss * (0.5 + 0.5 * vnoise(x * 1.1, y, z * 1.1)));
        uv.push(0, 0);
      }
      color.push(tmp.r, tmp.g, tmp.b);
    }
  }
  const stride = N + 1;
  const topIndex: number[] = [];
  const wallIndex: number[] = [];
  for (let r = 0; r < rings.length - 1; r += 1) {
    const target = r < 6 ? topIndex : wallIndex;
    for (let i = 0; i < N; i += 1) {
      const a = r * stride + i;
      const b = (r + 1) * stride + i;
      const c = r * stride + i + 1;
      const d = (r + 1) * stride + i + 1;
      target.push(a, c, b, b, c, d);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(position, 3));
  geometry.setAttribute("color", new THREE.Float32BufferAttribute(color, 3));
  geometry.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  geometry.setIndex([...topIndex, ...wallIndex]);
  geometry.addGroup(0, topIndex.length, 0);
  geometry.addGroup(topIndex.length, wallIndex.length, 1);
  geometry.computeVertexNormals();
  return geometry;
}

export function buildTerrain(kit: Kit, anisotropy: number): THREE.Mesh[] {
  const grass = textures.grassTexture();
  grass.anisotropy = anisotropy;
  const top = new THREE.MeshLambertMaterial({ vertexColors: true, map: grass });
  const wall = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });
  return kit.layout.tiers.map((l, index) => {
    const mesh = new THREE.Mesh(buildTierGeometry(l.tier, biomeFor(index, l.tier.summit), kit.quality), [top, wall]);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.userData = { kind: "ground", tier: index };
    kit.scene.add(mesh);
    return mesh;
  });
}

/** The sand path that winds over each terrace from the arrival through the stones to the platform. */
export function buildPaths(kit: Kit, anisotropy: number) {
  const texture = textures.pathTexture();
  texture.anisotropy = anisotropy;
  kit.layout.tiers.forEach((l, index) => {
    if (l.path.length < 2) return;
    const biome = biomeFor(index, l.tier.summit);
    const curve = new THREE.CatmullRomCurve3(l.path.map((spot) => new THREE.Vector3(spot.x, l.tier.y + 0.025, spot.z)), false, "centripetal");
    const samples = curve.getPoints(70);
    const width = l.tier.summit ? 1.9 : 1.2;
    const positions: number[] = [];
    const uvs: number[] = [];
    const indices: number[] = [];
    let along = 0;
    samples.forEach((point, i) => {
      const before = samples[Math.max(0, i - 1)];
      const after = samples[Math.min(samples.length - 1, i + 1)];
      const tx = after.x - before.x;
      const tz = after.z - before.z;
      const len = Math.hypot(tx, tz) || 1;
      const nx = -tz / len;
      const nz = tx / len;
      if (i > 0) along += point.distanceTo(samples[i - 1]);
      positions.push(point.x + nx * width * 0.5, point.y, point.z + nz * width * 0.5, point.x - nx * width * 0.5, point.y, point.z - nz * width * 0.5);
      uvs.push(0, along / 2.4, 1, along / 2.4);
      if (i > 0) {
        const a = (i - 1) * 2;
        indices.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
      }
    });
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
    geometry.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
    geometry.setIndex(indices);
    geometry.computeVertexNormals();
    const mesh = new THREE.Mesh(geometry, new THREE.MeshLambertMaterial({ map: texture, color: biome.path, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
    mesh.receiveShadow = true;
    kit.scene.add(mesh);
  });
}

// ---------------------------------------------------------------------------------------------------------------------
// Plants, rocks and small things

type Recipe = { flowers: number; tufts: number; bushes: number; round: number; pines: number; rocks: number; mushrooms: number; crystals: number; lanterns: number; banners: number; pillars: number };
const RECIPES: Record<Biome["key"], Recipe> = {
  meadow: { flowers: 240, tufts: 520, bushes: 8, round: 5, pines: 0, rocks: 6, mushrooms: 0, crystals: 0, lanterns: 2, banners: 0, pillars: 0 },
  grove: { flowers: 90, tufts: 420, bushes: 12, round: 8, pines: 8, rocks: 6, mushrooms: 16, crystals: 0, lanterns: 2, banners: 1, pillars: 0 },
  highland: { flowers: 80, tufts: 460, bushes: 4, round: 1, pines: 3, rocks: 16, mushrooms: 0, crystals: 0, lanterns: 2, banners: 3, pillars: 6 },
  crystal: { flowers: 70, tufts: 300, bushes: 3, round: 0, pines: 4, rocks: 10, mushrooms: 0, crystals: 12, lanterns: 4, banners: 0, pillars: 0 },
  summit: { flowers: 200, tufts: 180, bushes: 6, round: 4, pines: 0, rocks: 0, mushrooms: 0, crystals: 0, lanterns: 6, banners: 2, pillars: 0 }
};

const FLOWER_COLORS: Record<Biome["key"], string[]> = {
  meadow: ["#ff8fc8", "#ffd84d", "#ffffff", "#c59bff", "#ff9f6b"],
  grove: ["#ffffff", "#c9a8ff", "#ffe27a"],
  highland: ["#ffd24d", "#ff9a3d", "#fff0a8"],
  crystal: ["#9fe6ff", "#ffffff", "#c8b6ff"],
  summit: ["#ffe08a", "#ffffff", "#ffc2dc"]
};

const CROWN_TINT: Record<Biome["key"], string[]> = {
  meadow: ["#ffffff", "#f2ffe0", "#e6ffd0"],
  grove: ["#cfe8c8", "#bfe0bd", "#d6eed0"],
  highland: ["#fff2b0", "#ffe39a", "#e9e6a0"],
  crystal: ["#c8f0e6", "#d6f6ee", "#bfe6ee"],
  summit: ["#f7ffe8", "#ffffff", "#fff4d6"]
};

// A flared trunk, three forks and a stepped canopy. One shared mesh per species.
function treeGeometry(low: boolean): THREE.BufferGeometry {
  const branch = new THREE.CylinderGeometry(0.65, 1, 1, 7);
  const crown = new THREE.IcosahedronGeometry(1, low ? 0 : 1);
  const parts = [part(branch, "#75402e", matrixAt(0, 0.79, 0, 0.24, 1.65, 0.24, 0, 0, -0.07))];
  for (let i = 0; i < 3; i++) {
    const a = i * TAU / 3;
    parts.push(part(branch, "#905238", matrixAt(Math.cos(a) * 0.28, 1.2, -Math.sin(a) * 0.28, 0.115, 1, 0.115, a, 0, -0.73)));
    parts.push(part(branch, "#683c2d", matrixAt(Math.cos(a) * 0.24, 0.13, -Math.sin(a) * 0.24, 0.12, 0.69, 0.16, a, 0, 1)));
  }
  for (let i = 0; i < 12; i++) {
    const a = i * 2.4, r = (12 - i) * 0.063;
    const shade = ["#206651", "#368547", "#72b73d", "#add644"][Math.floor(i / 3)];
    parts.push(part(crown, shade, matrixAt(r * Math.cos(a), 1.57 + i * 0.106, r * Math.sin(a), 0.69, 0.45 + i * 0.016, 0.61, a, 0.16, 0.21), 0.23, i));
  }
  return merge(parts);
}

function bushGeometry(): THREE.BufferGeometry {
  const leaf = new THREE.IcosahedronGeometry(1, 0);
  return merge(Array.from({ length: 10 }, (_, i) => {
    const a = 2.4 * i, r = i < 6 ? 0.27 : 0.12;
    return part(leaf, i < 6 ? "#287959" : "#87c73e", matrixAt(Math.cos(a) * r, i < 6 ? 0.16 : 0.27, -Math.sin(a) * r, 0.15, 0.32, 0.14, a, 0, i < 6 ? -1.02 : -0.42), 0.2, i);
  }));
}

function bloomGeometry() {
  const petal = new THREE.OctahedronGeometry(1);
  const petals = Array.from({ length: 5 }, (_, i) => {
    const a = TAU * i / 5;
    return part(petal, "#ffffff", matrixAt(0.061 * Math.cos(a), 0, -0.061 * Math.sin(a), 0.074, 0.042, 0.058, a, 0, 0.32));
  });
  return merge([...petals, part(petal, "#ffe078", matrixAt(0, 0.039, 0, 0.06, 0.05, 0.06))]);
}

function rockGeometry(): THREE.BufferGeometry {
  const geometry = new THREE.DodecahedronGeometry(0.5, 0);
  const rand = mulberry32(31);
  const positions = geometry.attributes.position as THREE.BufferAttribute;
  const seen = new Map<string, THREE.Vector3>();
  for (let i = 0; i < positions.count; i += 1) {
    const key = `${positions.getX(i).toFixed(3)},${positions.getY(i).toFixed(3)},${positions.getZ(i).toFixed(3)}`;
    let offset = seen.get(key);
    if (!offset) {
      offset = new THREE.Vector3((rand() - 0.5) * 0.14, (rand() - 0.5) * 0.12, (rand() - 0.5) * 0.14);
      seen.set(key, offset);
    }
    positions.setXYZ(i, positions.getX(i) + offset.x, positions.getY(i) + offset.y, positions.getZ(i) + offset.z);
  }
  geometry.computeVertexNormals();
  return merge([part(geometry, "#bdb6ab", matrixAt(0, 0.22, 0, 1, 0.75, 1), 0.35, 13)]);
}

export function mushroomGeometry(cap = "#e0453b"): THREE.BufferGeometry {
  const parts = [
    part(new THREE.CylinderGeometry(0.035, 0.05, 0.14, 6), "#f4ecdc", matrixAt(0, 0.07, 0), 0.1, 40),
    part(new THREE.SphereGeometry(0.11, 8, 5, 0, TAU, 0, Math.PI / 2), cap, matrixAt(0, 0.13, 0, 1, 0.8, 1), 0.2, 41)
  ];
  for (const [x, z] of [[0.05, 0.03], [-0.04, 0.05], [0.0, -0.06]]) parts.push(part(new THREE.SphereGeometry(0.018, 4, 3), "#ffffff", matrixAt(x, 0.19, z), 0, 42));
  return merge(parts);
}

function crystalGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const specs: Array<[number, number, number, number, number]> = [[0, 0, 0.18, 1.1, 0], [0.22, 0.08, 0.12, 0.75, 0.35], [-0.2, -0.05, 0.12, 0.65, -0.4], [0.05, -0.22, 0.1, 0.5, 0.2]];
  specs.forEach(([x, z, radius, height, tilt], index) => {
    const body = new THREE.CylinderGeometry(radius * 0.7, radius, height * 0.7, 6);
    body.translate(0, height * 0.35, 0);
    const tip = new THREE.ConeGeometry(radius * 0.7, height * 0.3, 6);
    tip.translate(0, height * 0.7 + height * 0.15, 0);
    const m = matrixAt(x, 0, z, 1, 1, 1, index, tilt, tilt * 0.6);
    parts.push(part(body, "#8fd0ff", m, 0.25, 50 + index), part(tip, "#d9f2ff", m, 0.25, 60 + index));
  });
  return merge(parts);
}

function pillarGeometry(): THREE.BufferGeometry {
  return merge([
    part(new THREE.CylinderGeometry(0.26, 0.3, 1.7, 8), "#d8cdb8", matrixAt(0, 0.85, 0), 0.25, 70),
    part(new THREE.CylinderGeometry(0.36, 0.36, 0.14, 8), "#cabfa9", matrixAt(0, 1.75, 0), 0.2, 71),
    part(new THREE.CylinderGeometry(0.36, 0.38, 0.12, 8), "#cabfa9", matrixAt(0, 0.06, 0), 0.2, 72)
  ]);
}

function poleGeometry(): THREE.BufferGeometry {
  return merge([
    part(new THREE.CylinderGeometry(0.045, 0.06, 1.35, 6), "#4a4150", matrixAt(0, 0.67, 0), 0.1, 80),
    part(new THREE.BoxGeometry(0.28, 0.06, 0.28), "#3a3340", matrixAt(0, 1.36, 0), 0.1, 81)
  ]);
}

export type FloraResult = { glowSprites: THREE.Sprite[] };

export function buildFlora(kit: Kit, anisotropy: number): FloraResult {
  void anisotropy;
  const { scene, quality, layout } = kit;
  const tex = { glow: textures.glowTexture() };
  const bag = {
    round: [] as Item[], pine: [] as Item[], bush: [] as Item[], rock: [] as Item[], tuft: [] as Item[], stem: [] as Item[],
    head: [] as Item[], mushroom: [] as Item[], crystal: [] as Item[], pole: [] as Item[], lamp: [] as Item[], pillar: [] as Item[]
  };
  const cliff: Item[] = [];
  const moss: Item[] = [];
  const glowSprites: THREE.Sprite[] = [];
  const crystalGlow: Array<{ x: number; y: number; z: number }> = [];

  layout.tiers.forEach((l, index) => {
    const t = l.tier;
    const biome = biomeFor(index, t.summit);
    const recipe = RECIPES[biome.key];
    const rng = kit.rngs[index];
    const close = Math.abs(index - kit.focus) <= 2;
    const density = close ? Math.max(0.65, kit.thin) : kit.thin;
    const n = (count: number) => Math.round(count * quality.density * density);
    const y = t.y;
    const tints = CROWN_TINT[biome.key];

    // A pair of trees frames the gate, behind the walkable approach.
    if (t.summit) {
      for (const sign of [-1, 1]) {
        const x = sign * 3.78, z = layout.gate.z + 0.72;
        bag.round.push({ x, y, z, s: sign < 0 ? 1.47 : 1.21, ry: sign, color: "#fff2bc" });
        kit.blockers[index].push({ x, z, r: 0.32 });
        kit.avoid[index].push({ x, z, r: 0.78 });
      }
    }
    for (let i = 0; i < n(recipe.round); i += 1) {
      const spot = place(kit, index, 0.55, { zone: "sides", block: true, edge: 1.1 });
      if (spot) bag.round.push({ x: spot.x, y, z: spot.z, s: 0.8 + rng() * 0.7, ry: rng() * TAU, color: tints[Math.floor(rng() * tints.length)] });
    }
    for (let i = 0; i < n(recipe.pines); i += 1) {
      const spot = place(kit, index, 0.5, { zone: "sides", block: true, edge: 1.1 });
      if (spot) bag.pine.push({ x: spot.x, y, z: spot.z, s: 0.8 + rng() * 0.8, sy: 0.9 + rng() * 0.8, ry: rng() * TAU, color: tints[Math.floor(rng() * tints.length)] });
    }
    for (let i = 0; i < n(recipe.bushes); i += 1) {
      const spot = place(kit, index, 0.4, { zone: i % 2 ? "any" : "sides", block: true, edge: 0.8 });
      if (spot) bag.bush.push({ x: spot.x, y, z: spot.z, s: 0.8 + rng() * 0.9, ry: rng() * TAU, color: tints[Math.floor(rng() * tints.length)] });
    }
    for (let i = 0; i < n(recipe.rocks); i += 1) {
      const size = 0.6 + rng() * 1.2;
      const spot = place(kit, index, size * 0.45, { zone: "sides", block: true, edge: 0.9 });
      if (spot) bag.rock.push({ x: spot.x, y: y - 0.05, z: spot.z, s: size, sy: size * (0.7 + rng() * 0.5), ry: rng() * TAU, color: biome.rock });
    }
    for (let i = 0; i < n(recipe.mushrooms); i += 1) {
      const spot = place(kit, index, 0.15, { zone: "any", gap: 0.4 });
      if (spot) {
        const item = { x: spot.x, y, z: spot.z, s: 0.8 + rng() * 1.0, ry: rng() * TAU };
        bag.mushroom.push(item);
        kit.shrooms.push({ tier: index, ...item });
      }
    }
    for (let i = 0; i < n(recipe.crystals); i += 1) {
      const spot = place(kit, index, 0.5, { zone: i % 3 ? "sides" : "any", block: true, edge: 0.9 });
      if (!spot) continue;
      const hue = ["#7fd2ff", "#a58bff", "#7affd8"][Math.floor(rng() * 3)];
      bag.crystal.push({ x: spot.x, y, z: spot.z, s: 0.8 + rng() * 0.9, ry: rng() * TAU, color: hue });
      if (i % 3 === 0) crystalGlow.push({ x: spot.x, y: y + 0.5, z: spot.z });
    }
    for (let i = 0; i < n(recipe.pillars); i += 1) {
      const spot = place(kit, index, 0.5, { zone: "sides", block: true, edge: 0.9 });
      if (spot) bag.pillar.push({ x: spot.x, y: y - 0.05, z: spot.z, s: 0.8 + rng() * 0.25, sy: 0.4 + rng() * 0.7, ry: rng() * TAU, tilt: rng() < 0.3 ? (rng() - 0.5) * 0.5 : 0, color: "#ffffff" });
    }
    const lanternCount = Math.max(1, Math.round(recipe.lanterns * (quality.density > 0.5 ? 1 : 0.5) * kit.thin));
    for (let i = 0; i < lanternCount; i += 1) {
      const spot = place(kit, index, 0.3, { zone: "sides", block: true, edge: 0.9 });
      if (!spot) continue;
      bag.pole.push({ x: spot.x, y, z: spot.z });
      bag.lamp.push({ x: spot.x, y: y + 1.33, z: spot.z });
      kit.lamps.push({ x: spot.x, y: y + 1.33, z: spot.z });
      const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex.glow, color: "#ffc86a", transparent: true, opacity: 0.8, blending: THREE.AdditiveBlending, depthWrite: false }));
      glow.scale.setScalar(1.7);
      glow.position.set(spot.x, y + 1.33, spot.z);
      scene.add(glow);
      glowSprites.push(glow);
    }

    // Flowers in patches, and grass tufts everywhere.
    const flowerColors = FLOWER_COLORS[biome.key];
    const patches: Spot[] = [];
    for (let i = 0; i < 7; i += 1) {
      const centre = freeSpot(layout, index, rng, { r: 0.3, edge: 0.6, pathGap: 0.3 });
      if (centre) patches.push(centre);
    }
    for (let i = 0; i < n(recipe.flowers) && patches.length; i += 1) {
      const patch = patches[i % patches.length];
      const x = patch.x + (rng() + rng() + rng() - 1.5) * 2.2;
      const z = patch.z + (rng() + rng() + rng() - 1.5) * 1.8;
      if (!isFreeAt(layout, index, x, z, 0.12, { edge: 0.6, pathGap: 0.35 })) continue;
      const patchColor = flowerColors[(i % patches.length) % flowerColors.length];
      const scale = 0.8 + rng() * 0.6;
      bag.stem.push({ x, y, z, s: scale, ry: rng() * TAU });
      bag.head.push({ x, y: y + 0.22 * scale, z, s: scale, color: rng() < 0.75 ? patchColor : flowerColors[Math.floor(rng() * flowerColors.length)] });
    }
    const grassTint = new THREE.Color(biome.grass).lerp(new THREE.Color("#ffffff"), 0.25);
    for (let i = 0; i < n(recipe.tufts); i += 1) {
      const x = t.cx + (rng() * 2 - 1) * t.a;
      const z = t.cz - t.b + rng() * 2 * t.b;
      if (!isFreeAt(layout, index, x, z, 0.1, { edge: 0.5, pathGap: 0.5 })) continue;
      const shade = 0.85 + rng() * 0.3;
      bag.tuft.push({ x, y, z, s: 0.7 + rng() * 0.9, sy: 0.7 + rng() * 0.8, ry: rng() * TAU, color: new THREE.Color(grassTint).multiplyScalar(shade) });
    }

    // Independent seed keeps the route, collectibles and slimes stable when detail changes.
    const edgeRand = mulberry32(3187 + index);
    // Uniform x spacing keeps the centre of a superellipse from opening gaps.
    // Far terraces keep their faceted base wall, no extra instances on the hidden floors.
    const columns = close || t.summit || index === 0 ? Math.ceil(2 * t.a / 1.18) : 0;
    const pitch = 2 * t.a / Math.max(columns, 1);
    for (let i = 0; i < columns; i++) {
      const x = t.cx - t.a + pitch * (i + 0.5);
      const z = tierEdgeZ(t, x)! + 0.13;
      const width = pitch * (1.03 + edgeRand() * 0.32);
      const drop = 0.13 + edgeRand() * 0.58;
      const tilt = edgeRand() * 0.16 - 0.08;
      const height = 1.49 + edgeRand() * 0.51;
      const color = new THREE.Color(biome.rock).lerp(new THREE.Color(biome.rockDark), edgeRand() * 0.7);
      cliff.push({ x, y: y - height - drop, z, s: width, sy: height, tilt, color });
      if (edgeRand() < 0.74) moss.push({ x, y: y - 0.24, z, s: width * 0.86, sy: 0.29 + drop * 0.4, tilt, color: biome.grass });
    }
    // Low hedges and rocks along the front lip.
    const specials = [l.landUp];
    for (let i = 0; i < 44; i += 1) {
      if (kit.thin < 1 && i % Math.ceil(1 / kit.thin) !== 0) continue;
      const theta = (i / 44) * TAU;
      const o = outlinePoint(t, theta);
      if (o.z < 0) continue;
      const x = t.cx + o.x * 0.955;
      const z = t.cz + o.z * 0.955;
      const next = layout.tiers[index + 1]?.tier;
      if (next && Math.hypot(x - next.cx, z - next.cz) < 0.1) continue;
      if (specials.some((spot) => Math.hypot(spot.x - x, spot.z - z) < 2.1) || Math.hypot(l.chest.x - x, l.chest.z - z) < 1.6) continue;
      if (i % 3 === 0) bag.rock.push({ x, y: y - 0.05, z, s: 0.5 + rng() * 0.45, sy: 0.4 + rng() * 0.3, ry: rng() * TAU, color: biome.rock });
      else bag.bush.push({ x, y, z, s: 0.7 + rng() * 0.5, ry: rng() * TAU, color: tints[Math.floor(rng() * tints.length)] });
    }
  });

  const foliage = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });
  const sway = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });
  // Wind: crowns and bushes lean with a slow wave, more the higher the vertex sits. Skipped for reduced motion.
  if (!quality.reduced) {
    const wind = { value: 0 };
    sway.onBeforeCompile = (shader) => {
      shader.uniforms.uWind = wind;
      shader.vertexShader = "uniform float uWind;\n" + shader.vertexShader.replace(
        "#include <begin_vertex>",
        `#include <begin_vertex>
        vec3 base = vec3(instanceMatrix[3][0], 0.0, instanceMatrix[3][2]);
        float ph = base.x * 0.7 + base.z * 0.5;
        float lean = max(position.y, 0.0);
        float amp = lean * lean * 0.012;
        transformed.x += sin(uWind * 1.3 + ph) * amp;
        transformed.z += cos(uWind * 1.0 + ph * 1.3) * amp * 0.7;`,
      );
    };
    kit.updaters.push((_dt, time) => { wind.value = time; });
  }
  const soft = new THREE.MeshLambertMaterial({ vertexColors: true });
  const add = (mesh: THREE.InstancedMesh | null) => { if (mesh) scene.add(mesh); };
  const ledge = new THREE.DodecahedronGeometry(1).scale(0.82, 1, 0.28);
  add(makeInstanced(ledge, new THREE.MeshLambertMaterial({ flatShading: true }), cliff));
  add(makeInstanced(new THREE.IcosahedronGeometry(1).scale(0.82, 1, 0.34), new THREE.MeshLambertMaterial({ flatShading: true }), moss));
  // Soft contact shadows also work on devices without shadow maps.
  const shade: Item[] = [];
  for (const [items, radius] of [[bag.round, 2.65], [bag.pine, 2.1], [bag.bush, 1.34], [bag.rock, 1.25]] as const) {
    for (const item of items) {
      shade.push({ x: item.x, y: item.y + (items === bag.rock ? 0.064 : 0.014), z: item.z, s: radius * (item.s ?? 1) });
    }
  }
  add(makeInstanced(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ map: tex.glow, color: "#143745", transparent: true, opacity: 0.55, depthWrite: false }), shade));
  add(makeInstanced(treeGeometry(quality.tier === "low" || layout.count > 16), sway, bag.round, { cast: true }));
  if (bag.pine.length) {
    const pine = pineGeometry(quality.tier === "low").scale(2.85, 2.85, 2.85);
    add(makeInstanced(pine, sway, bag.pine, { cast: true }));
  }
  add(makeInstanced(bushGeometry(), sway, bag.bush, { cast: true }));
  add(makeInstanced(rockGeometry(), foliage, bag.rock, { cast: true }));
  if (bag.tuft.length) {
    const grass = grassField(bag.tuft, quality.tier === "low", quality.reduced);
    add(grass.mesh);
    kit.updaters.push((_dt, time, frame) => grass.update(time, frame.hero));
  }
  add(makeInstanced(new THREE.CylinderGeometry(0.012, 0.014, 0.22, 4).translate(0, 0.11, 0), new THREE.MeshLambertMaterial({ color: "#4f9b45" }), bag.stem));
  add(makeInstanced(bloomGeometry(), new THREE.MeshLambertMaterial({ vertexColors: true, color: 0xffffff, emissive: new THREE.Color("#ffffff"), emissiveIntensity: 0.12 }), bag.head));
  kit.shroomMesh = makeInstanced(mushroomGeometry(), soft, bag.mushroom, { cast: true });
  add(kit.shroomMesh);
  const crystalMaterial = new THREE.MeshLambertMaterial({ vertexColors: true, emissive: new THREE.Color("#3f8fff"), emissiveIntensity: 0.55 });
  add(makeInstanced(crystalGeometry(), crystalMaterial, bag.crystal, { cast: true }));
  add(makeInstanced(pillarGeometry(), foliage, bag.pillar, { cast: true }));
  add(makeInstanced(poleGeometry(), soft, bag.pole, { cast: true }));
  add(makeInstanced(new THREE.BoxGeometry(0.22, 0.3, 0.22), new THREE.MeshBasicMaterial({ color: "#ffe2a0" }), bag.lamp));
  for (const spot of crystalGlow) {
    const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex.glow, color: "#8fd0ff", transparent: true, opacity: 0.5, blending: THREE.AdditiveBlending, depthWrite: false }));
    glow.scale.setScalar(2.2);
    glow.position.set(spot.x, spot.y, spot.z);
    scene.add(glow);
    glowSprites.push(glow);
  }
  kit.updaters.push((_dt, time) => {
    glowSprites.forEach((sprite, index) => { sprite.material.opacity = 0.62 + Math.sin(time * 2.2 + index * 1.7) * 0.18; });
  });
  return { glowSprites };
}

// ---------------------------------------------------------------------------------------------------------------------
// Camp, pond, waterfall, banners

export function buildCamp(kit: Kit) {
  const index = kit.layout.tiers.findIndex((l) => biomeFor(l.tier.index, l.tier.summit).key === "grove");
  if (index < 0) return;
  const spot = place(kit, index, 1.5, { zone: "back", block: true, edge: 1.3 });
  if (!spot) return;
  const y = kit.layout.tiers[index].tier.y;
  const glow = textures.glowTexture();
  const group = new THREE.Group();
  group.position.set(spot.x, y, spot.z);
  group.rotation.y = 0.5;
  const tent = new THREE.Mesh(new THREE.ConeGeometry(1.05, 1.25, 4), new THREE.MeshLambertMaterial({ color: "#e0654f", flatShading: true }));
  tent.rotation.y = Math.PI / 4;
  tent.position.y = 0.62;
  tent.castShadow = true;
  const door = new THREE.Mesh(new THREE.ConeGeometry(0.34, 0.8, 3), new THREE.MeshLambertMaterial({ color: "#5b2c2c" }));
  door.position.set(0, 0.4, 0.62);
  door.scale.set(1, 1, 0.2);
  const stripe = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 1.5, 5), new THREE.MeshLambertMaterial({ color: "#7a5a3a" }));
  stripe.position.y = 1.4;
  const flag = new THREE.Mesh(new THREE.PlaneGeometry(0.4, 0.25), new THREE.MeshLambertMaterial({ color: "#ffd24d", side: THREE.DoubleSide }));
  flag.position.set(0.2, 2.0, 0);
  group.add(tent, door, stripe, flag);
  // Campfire in front of the tent.
  const fire = new THREE.Group();
  fire.position.set(1.7, 0, 1.2);
  const logMaterial = new THREE.MeshLambertMaterial({ color: "#6a4527" });
  for (let i = 0; i < 3; i += 1) {
    const log = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.55, 6), logMaterial);
    log.rotation.z = Math.PI / 2;
    log.rotation.y = (i / 3) * Math.PI;
    log.position.y = 0.06;
    log.castShadow = true;
    fire.add(log);
  }
  const flames: THREE.Sprite[] = [];
  for (const [color, size, lift] of [["#ff8a2b", 0.9, 0.35], ["#ffd05a", 0.6, 0.38], ["#fff3b0", 0.35, 0.34]] as const) {
    const flame = new THREE.Sprite(new THREE.SpriteMaterial({ map: glow, color, transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending, depthWrite: false }));
    flame.scale.set(size * 0.7, size, 1);
    flame.position.y = lift;
    fire.add(flame);
    flames.push(flame);
  }
  const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: glow, color: "#ff9a3d", transparent: true, opacity: 0.35, blending: THREE.AdditiveBlending, depthWrite: false }));
  halo.scale.setScalar(3.2);
  halo.position.y = 0.5;
  fire.add(halo);
  group.add(fire);
  kit.scene.add(group);
  kit.updaters.push((_dt, time) => {
    flames.forEach((flame, i) => {
      const k = 1 + Math.sin(time * (9 + i * 3) + i) * 0.12;
      flame.scale.set(flame.scale.x, (0.9 - i * 0.28) * k, 1);
    });
    halo.material.opacity = 0.32 + Math.sin(time * 7) * 0.06;
  });
}

export type Pond = { x: number; z: number; r: number; tier: number };

/** A pond on terrace 0 under a waterfall that falls from the wall of terrace 1. */
export function buildPond(kit: Kit): Pond | null {
  const lower = kit.layout.tiers[0];
  const upper = kit.layout.tiers[1];
  if (!upper || upper.tier.summit && kit.layout.count < 1) return null;
  const side = lower.dir === 1 ? -1 : 1;
  const px = side * lower.tier.a * (kit.focus === 0 ? 0.87 : 0.76);
  const edge = tierEdgeZ(upper.tier, px);
  if (edge === null) return null;
  const radius = 1.7;
  const pz = edge + 2.1;
  const y = lower.tier.y;
  const circle = { x: px, z: pz, r: radius + 0.15 };
  kit.avoid[0].push(circle);
  kit.blockers[0].push(circle);
  const glow = textures.glowTexture();
  const group = new THREE.Group();
  group.position.set(px, y, pz);
  const rim = new THREE.Mesh(new THREE.CircleGeometry(radius + 0.28, 40), new THREE.MeshLambertMaterial({ color: "#6e6a52" }));
  rim.rotation.x = -Math.PI / 2;
  rim.position.y = 0.012;
  rim.receiveShadow = true;
  const water = springWater(radius, radius, 0.95);
  water.position.y = 0.035;
  group.add(rim, water);
  const lilyMaterial = new THREE.MeshLambertMaterial({ color: "#58b04a" });
  const lilies: THREE.Mesh[] = [];
  const rng = mulberry32(99);
  for (let i = 0; i < 6; i += 1) {
    const lily = new THREE.Mesh(new THREE.CircleGeometry(0.2 + rng() * 0.1, 10, 0.4, TAU - 0.6), lilyMaterial);
    lily.rotation.x = -Math.PI / 2;
    const angle = rng() * TAU;
    const dist = rng() * (radius - 0.5);
    lily.position.set(Math.cos(angle) * dist, 0.045, Math.sin(angle) * dist);
    lily.rotation.z = rng() * TAU;
    group.add(lily);
    lilies.push(lily);
    if (i % 2 === 0) {
      const flower = new THREE.Mesh(new THREE.SphereGeometry(0.06, 6, 4), new THREE.MeshLambertMaterial({ color: "#ff8fc8" }));
      flower.position.set(lily.position.x, 0.1, lily.position.z);
      group.add(flower);
    }
  }
  const sparkles: THREE.Sprite[] = [];
  for (let i = 0; i < 7; i += 1) {
    const sparkle = new THREE.Sprite(new THREE.SpriteMaterial({ map: glow, color: "#ffffff", transparent: true, opacity: 0.8, blending: THREE.AdditiveBlending, depthWrite: false }));
    sparkle.scale.setScalar(0.22);
    const angle = rng() * TAU;
    const dist = rng() * (radius - 0.3);
    sparkle.position.set(Math.cos(angle) * dist, 0.08, Math.sin(angle) * dist);
    group.add(sparkle);
    sparkles.push(sparkle);
  }
  // Waterfall on the wall behind the pond.
  const fallTexture = textures.waterfallTexture();
  fallTexture.repeat.set(1, 1.6);
  const height = upper.tier.y - y;
  const fall = new THREE.Mesh(new THREE.PlaneGeometry(1.5, height + 0.3), new THREE.MeshBasicMaterial({ map: fallTexture, transparent: true, opacity: 0.9, depthWrite: false, side: THREE.DoubleSide }));
  fall.position.set(px, y + height / 2 + 0.05, edge + 0.42);
  kit.scene.add(fall);
  const mist: THREE.Sprite[] = [];
  for (let i = 0; i < 4; i += 1) {
    const puff = new THREE.Sprite(new THREE.SpriteMaterial({ map: glow, color: "#e6f6ff", transparent: true, opacity: 0.45, blending: THREE.AdditiveBlending, depthWrite: false }));
    puff.scale.setScalar(1.4 + i * 0.25);
    puff.position.set(px + (i - 1.5) * 0.3, y + 0.35, edge + 0.9);
    kit.scene.add(puff);
    mist.push(puff);
  }
  kit.scene.add(group);
  kit.updaters.push((_dt, time) => {
    if (kit.quality.reduced) return;
    water.material.uniforms.time.value = time;
    fallTexture.offset.y = -time * 0.9;
    sparkles.forEach((sparkle, i) => { sparkle.material.opacity = 0.3 + Math.max(0, Math.sin(time * 3 + i * 2.1)) * 0.7; });
    lilies.forEach((lily, i) => { lily.position.y = 0.045 + Math.sin(time * 1.4 + i) * 0.006; });
    mist.forEach((puff, i) => { puff.material.opacity = 0.35 + Math.sin(time * 1.6 + i) * 0.12; });
  });
  const pond: Pond = { x: px, z: pz, r: radius, tier: 0 };
  kit.pond = pond;
  return pond;
}

export function buildBanners(kit: Kit) {
  const flags: Array<{ geometry: THREE.PlaneGeometry; base: Float32Array }> = [];
  const poleMaterial = new THREE.MeshLambertMaterial({ color: "#6a5a4a" });
  const colors = ["#e0524a", "#3f7be0", "#ffc93d"];
  kit.layout.tiers.forEach((l, index) => {
    const biome = biomeFor(index, l.tier.summit);
    const count = Math.round(RECIPES[biome.key].banners * (kit.quality.density > 0.5 ? 1 : 0.5) * kit.thin);
    for (let i = 0; i < count; i += 1) {
      const spot = place(kit, index, 0.3, { zone: "sides", block: true, edge: 1 });
      if (!spot) continue;
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.05, 2.4, 6), poleMaterial);
      pole.position.set(spot.x, l.tier.y + 1.2, spot.z);
      pole.castShadow = true;
      const geometry = new THREE.PlaneGeometry(0.95, 0.6, 8, 3);
      geometry.translate(0.475, 0, 0);
      const flag = new THREE.Mesh(geometry, new THREE.MeshLambertMaterial({ color: colors[(index + i) % colors.length], side: THREE.DoubleSide }));
      flag.position.set(spot.x + 0.04, l.tier.y + 2.0, spot.z);
      flag.rotation.y = (i % 2 ? 0.5 : -0.5);
      flag.castShadow = true;
      kit.scene.add(pole, flag);
      flags.push({ geometry, base: (geometry.attributes.position.array as Float32Array).slice() });
    }
  });
  kit.updaters.push((_dt, time) => {
    flags.forEach(({ geometry, base }, flagIndex) => {
      const positions = geometry.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < positions.count; i += 1) {
        const x = base[i * 3];
        positions.setZ(i, Math.sin(time * 4 + x * 5 + flagIndex) * 0.09 * (x / 0.95));
      }
      positions.needsUpdate = true;
    });
  });
}

// ---------------------------------------------------------------------------------------------------------------------
// Sky, clouds, faraway land and light

export type Sky = { dome: THREE.Mesh; sunDirection: THREE.Vector3 };

export function buildSky(kit: Kit, day: Daylight = daylightFor(12)): Sky {
  const { scene, quality, layout } = kit;
  // The mountain of a high level is taller and deeper: the clouds, islands and haze mountains stand around its middle and
  // spread out with it. For the first four steps nothing moves.
  const grow = Math.max(1, layout.count / 4);
  const midZ = (layout.tiers[0].tier.cz + layout.tiers[layout.count].tier.cz) / 2 + 13.2;
  const lift = Math.max(0, layout.tiers[layout.count].tier.y - 11.6);
  const sunDirection = new THREE.Vector3(-0.2, day.sunHeight, -0.86).normalize();
  const dome = new THREE.Mesh(
    new THREE.SphereGeometry(260, 32, 20),
    new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      uniforms: {
        uTop: { value: new THREE.Color(day.top) },
        uMid: { value: new THREE.Color(day.mid) },
        uHorizon: { value: new THREE.Color(day.horizon) },
        uBelow: { value: new THREE.Color(day.below) },
        uSunDir: { value: sunDirection },
        uSunColor: { value: new THREE.Color(day.sunColor) },
        uNight: { value: day.night }
      },
      vertexShader: "varying vec3 vDir; void main(){ vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
      fragmentShader: `
        uniform vec3 uTop; uniform vec3 uMid; uniform vec3 uHorizon; uniform vec3 uBelow; uniform vec3 uSunDir; uniform vec3 uSunColor; uniform float uNight;
        varying vec3 vDir;
        void main(){
          vec3 d = normalize(vDir);
          float h = d.y;
          vec3 up = mix(uMid, uTop, smoothstep(0.2, 0.85, h));
          up = mix(uHorizon, up, smoothstep(0.0, 0.32, h));
          vec3 down = mix(uHorizon, uBelow, smoothstep(0.0, -0.35, h));
          vec3 col = h >= 0.0 ? up : down;
          float sd = max(dot(d, uSunDir), 0.0);
          col += uSunColor * (pow(sd, 900.0) * 2.4 + pow(sd, 40.0) * 0.3 + pow(sd, 9.0) * 0.08);
          if (uNight > 0.02 && h > 0.05) {
            vec3 cell = floor(d * 120.0);
            float r = fract(sin(dot(cell, vec3(12.9898, 78.233, 37.719))) * 43758.5453);
            vec3 f = fract(d * 120.0) - 0.5;
            col += vec3(1.0, 0.95, 0.85) * step(0.9965, r) * smoothstep(0.35, 0.0, length(f)) * uNight * smoothstep(0.05, 0.4, h);
          }
          gl_FragColor = vec4(col, 1.0);
        }`
    })
  );
  dome.renderOrder = -100;
  dome.frustumCulled = false;
  scene.add(dome);

  const glow = textures.glowTexture();
  const sunGlow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glow, color: day.sunColor, transparent: true, opacity: 0.55 - day.night * 0.2, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
  sunGlow.scale.setScalar(56);
  sunGlow.position.copy(sunDirection).multiplyScalar(220);
  scene.add(sunGlow);

  // Sea of clouds below.
  const decks: THREE.Mesh[] = [];
  [[-6.5, 0.5], [-10.5, 1.5], [-16, 2.5]].forEach(([y, seed], i) => {
    const deck = new THREE.Mesh(new THREE.PlaneGeometry(440, 440), new THREE.MeshBasicMaterial({ map: textures.cloudDeckTexture(seed), transparent: true, opacity: 0.95 - i * 0.08, depthWrite: false, fog: true }));
    deck.rotation.x = -Math.PI / 2;
    deck.position.set(0, y, -10);
    scene.add(deck);
    decks.push(deck);
  });

  // Cloud puffs around the mountain.
  const puff = textures.puffTexture();
  const rng = mulberry32(404);
  const puffs: THREE.Sprite[] = [];
  for (let i = 0; i < quality.clouds; i += 1) {
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: puff, color: i % 4 ? "#ffffff" : "#f1e6ff", transparent: true, opacity: 0.92, depthWrite: false, fog: true }));
    const angle = rng() * TAU;
    const radius = (22 + rng() * 60) * grow;
    const low = rng() < 0.55;
    sprite.position.set(Math.cos(angle) * radius, low ? -4 + rng() * 5 : 4 + rng() * (22 + lift), -14 + midZ + Math.sin(angle) * radius);
    sprite.scale.set(14 + rng() * 22, 7 + rng() * 9, 1);
    sprite.userData.drift = (rng() - 0.5) * 0.35;
    scene.add(sprite);
    puffs.push(sprite);
  }

  // Faraway mountains in the haze.
  const mountainMaterial = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true, fog: true });
  for (let i = 0; i < 9; i += 1) {
    const angle = (i / 9) * TAU + rng() * 0.4;
    const radius = (150 + rng() * 40) * Math.max(1, grow * 0.6);
    const height = 36 + rng() * 40;
    const cone = new THREE.ConeGeometry(18 + rng() * 22, height, 7, 3);
    const positions = cone.attributes.position as THREE.BufferAttribute;
    for (let v = 0; v < positions.count; v += 1) {
      const nx = positions.getX(v);
      const nz = positions.getZ(v);
      if (positions.getY(v) < height / 2 - 0.1) positions.setXYZ(v, nx * (1 + (vnoise(nx * 0.2, i, nz * 0.2) - 0.5) * 0.5), positions.getY(v) + (vnoise(nx * 0.3, 2, nz * 0.3) - 0.5) * 5, nz * (1 + (vnoise(nz * 0.2, i, nx * 0.2) - 0.5) * 0.5));
    }
    const mountain = new THREE.Mesh(part(cone, i % 2 ? "#8da0d8" : "#9bb0e3", undefined, 0.3, 90 + i), mountainMaterial);
    mountain.position.set(Math.cos(angle) * radius, height / 2 - 24, -20 + midZ + Math.sin(angle) * radius);
    scene.add(mountain);
  }

  // Small floating islands.
  const islandMaterial = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });
  const islands: Array<{ mesh: THREE.Mesh; base: number; phase: number }> = [];
  for (let i = 0; i < quality.islands; i += 1) {
    const angle = (i / quality.islands) * TAU + rng() * 0.6;
    const radius = (42 + rng() * 40) * grow;
    const r = 3 + rng() * 3.2;
    const topY = 0.35;
    const parts: THREE.BufferGeometry[] = [
      part(new THREE.CylinderGeometry(r, r * 0.96, 0.7, 9), "#7ccf5c", matrixAt(0, topY - 0.35, 0), 0.25, 110 + i),
      part(new THREE.ConeGeometry(r * 0.95, r * 1.7, 9, 2), "#8c7f70", matrixAt(0, topY - 0.7 - r * 0.85, 0, 1, 1, 1, 0, Math.PI), 0.35, 120 + i)
    ];
    const trees = 1 + Math.floor(rng() * 3);
    for (let k = 0; k < trees; k += 1) {
      const tx = (rng() - 0.5) * r * 1.1;
      const tz = (rng() - 0.5) * r * 1.1;
      parts.push(part(new THREE.CylinderGeometry(0.07, 0.1, 0.5, 5), "#6b4a2e", matrixAt(tx, topY + 0.25, tz), 0.2, 130 + k));
      parts.push(part(new THREE.IcosahedronGeometry(0.55 + rng() * 0.25, 1), "#58b04a", matrixAt(tx, topY + 0.85, tz), 0.3, 140 + k));
    }
    const mesh = new THREE.Mesh(merge(parts), islandMaterial);
    mesh.position.set(Math.cos(angle) * radius, -2 + rng() * (16 + lift), -14 + midZ + Math.sin(angle) * radius);
    mesh.castShadow = false;
    scene.add(mesh);
    islands.push({ mesh, base: mesh.position.y, phase: rng() * TAU });
  }

  // Shafts of light slanting down through the air.
  const beams: THREE.Mesh[] = [];
  if (quality.shafts > 0) {
    const beamTexture = textures.beamTexture();
    for (let i = 0; i < quality.shafts; i += 1) {
      const beam = new THREE.Mesh(new THREE.PlaneGeometry(2.4 + rng() * 2.6, 26), new THREE.MeshBasicMaterial({ map: beamTexture, transparent: true, opacity: 0.16 + rng() * 0.1, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false }));
      beam.userData = { offset: new THREE.Vector3(-14 + i * 6.5 + rng() * 3, 8 + rng() * 5, -8 - rng() * 14), phase: rng() * TAU };
      beam.rotation.z = 0.32;
      scene.add(beam);
      beams.push(beam);
    }
  }

  kit.updaters.push((dt, time, frame) => {
    dome.position.copy(frame.camera.position);
    sunGlow.position.copy(frame.camera.position).addScaledVector(sunDirection, 220);
    decks.forEach((deck, i) => { deck.position.x = Math.sin(time * 0.03 + i) * 6 + frame.camera.position.x * 0.2; deck.position.z = -10 + frame.camera.position.z * 0.2; });
    if (!quality.reduced) puffs.forEach((sprite) => { sprite.position.x += sprite.userData.drift * dt; });
    islands.forEach((island) => { island.mesh.position.y = island.base + Math.sin(time * 0.4 + island.phase) * 0.45; });
    beams.forEach((beam) => {
      const o = beam.userData.offset as THREE.Vector3;
      beam.position.set(frame.hero.x + o.x, frame.hero.y + o.y, frame.hero.z + o.z);
      beam.quaternion.copy(frame.camera.quaternion);
      beam.rotateZ(0.32);
      (beam.material as THREE.MeshBasicMaterial).opacity = 0.14 + (0.5 + 0.5 * Math.sin(time * 0.5 + (beam.userData.phase as number))) * 0.12;
    });
  });
  return { dome, sunDirection };
}

export type Lights = { sun: THREE.DirectionalLight };

export function buildLights(kit: Kit, day: Daylight = daylightFor(12)): Lights {
  const { scene, quality } = kit;
  const { sun, ambient } = skyLight(scene, "valley");
  ambient.color.set(day.ambient);
  ambient.groundColor.set(day.ground);
  ambient.intensity = day.ambientIntensity;
  sun.color.set(day.sunLight);
  sun.intensity = day.sunIntensity;
  const offset = new THREE.Vector3(-18, 8 + day.sunHeight * 24, 9);
  if (quality.shadowMap) {
    sun.castShadow = true;
    sun.shadow.mapSize.set(quality.shadowMap, quality.shadowMap);
    const camera = sun.shadow.camera;
    camera.left = -17;
    camera.right = 17;
    camera.top = 17;
    camera.bottom = -17;
    camera.near = 2;
    camera.far = 70;
    sun.shadow.bias = -0.0004;
    sun.shadow.normalBias = 0.05;
    sun.shadow.radius = 3;
  }
  const rim = new THREE.DirectionalLight("#a8c8ff", 0.8);
  rim.position.set(12, 8, -22);
  scene.add(rim);
  kit.updaters.push((_dt, _time, frame) => {
    sun.target.position.copy(frame.hero);
    sun.position.copy(frame.hero).add(offset);
  });
  scene.fog = new THREE.Fog(day.fog, day.fogNear, day.fogFar);
  return { sun };
}

/**
 * The night trail: lanterns glow warm and flicker like torches, and fireflies drift around the hero. Only when the phone clock
 * says it is dark; by day nothing is added. Two draw calls, no lights.
 */
export function buildNight(kit: Kit, day: Daylight): void {
  if (day.night < 0.25) return;
  const strength = Math.min(1, (day.night - 0.15) / 0.6);
  const glow = textures.glowTexture();
  if (kit.lamps.length) {
    const positions = new Float32Array(kit.lamps.length * 3);
    kit.lamps.forEach((lamp, i) => { positions[i * 3] = lamp.x; positions[i * 3 + 1] = lamp.y + 0.05; positions[i * 3 + 2] = lamp.z; });
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    const material = new THREE.PointsMaterial({ map: glow, color: "#ffb25c", size: 2.6, sizeAttenuation: true, transparent: true, opacity: 0.85 * strength, blending: THREE.AdditiveBlending, depthWrite: false, fog: false });
    const points = new THREE.Points(geometry, material);
    points.frustumCulled = false;
    kit.scene.add(points);
    if (!kit.quality.reduced) {
      kit.updaters.push((_dt, time) => {
        material.size = 2.6 + Math.sin(time * 9) * 0.12 + Math.sin(time * 23.7) * 0.08;
        material.opacity = (0.8 + Math.sin(time * 7.3) * 0.08 + Math.sin(time * 17) * 0.05) * strength;
      });
    }
  }
  // Fireflies: slow, blinking, kept around the hero.
  const count = kit.quality.tier === "low" ? 14 : kit.quality.tier === "mid" ? 26 : 40;
  const seeds = Array.from({ length: count }, (_, i) => ({ x: ((i * 0.618) % 1) * 2 - 1, y: ((i * 0.331) % 1), z: ((i * 0.771) % 1) * 2 - 1, speed: 0.25 + ((i * 0.37) % 0.4), phase: (i * 1.37) % (Math.PI * 2) }));
  const fly = new Float32Array(count * 3);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.BufferAttribute(fly, 3));
  const material = new THREE.PointsMaterial({ map: glow, color: "#d8ff7a", size: 0.8, sizeAttenuation: true, transparent: true, opacity: 0.9 * strength, blending: THREE.AdditiveBlending, depthWrite: false, fog: false });
  const points = new THREE.Points(geometry, material);
  points.frustumCulled = false;
  kit.scene.add(points);
  kit.updaters.push((_dt, time, frame) => {
    seeds.forEach((seed, i) => {
      const t = kit.quality.reduced ? 0 : time * seed.speed + seed.phase;
      fly[i * 3] = frame.hero.x + seed.x * 8 + Math.sin(t) * 0.7;
      fly[i * 3 + 1] = frame.hero.y + 0.4 + seed.y * 2.2 + Math.sin(t * 1.3) * 0.3;
      fly[i * 3 + 2] = frame.hero.z + seed.z * 8 + Math.cos(t * 0.9) * 0.7;
    });
    geometry.attributes.position.needsUpdate = true;
    material.opacity = (0.55 + Math.sin(time * 2.1) * 0.35) * strength;
  });
}
