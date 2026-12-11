import * as THREE from "three";
import { TRAIL_ITEMS, trailItem } from "@/lib/trailPack";
import * as textures from "./trailTextures";
import { disposeScene, matrixAt, merge, part } from "./trailWorld";

// The things of the backpack drawn in code (no files): what the hero holds, wears on the head and on the body, and how an
// item looks lying on a step or in a picture of the backpack. Items are modelled at the size they have in the hero's hand.

const TAU = Math.PI * 2;

// Every item of the catalog has a model: a missing one is a compile error.
type KeyOf<S extends "hand" | "top" | "hat"> = Extract<(typeof TRAIL_ITEMS)[number], { slot: S }>["key"];

type Move = { s?: number; sx?: number; sy?: number; sz?: number; rx?: number; ry?: number; rz?: number };
const at = (x: number, y: number, z: number, o: Move = {}) => matrixAt(x, y, z, o.sx ?? o.s ?? 1, o.sy ?? o.s ?? 1, o.sz ?? o.s ?? 1, o.ry ?? 0, o.rx ?? 0, o.rz ?? 0);

const cyl = (r: number, h: number, x: number, y: number, z: number, color: string, seed: number, o: Move & { top?: number; seg?: number; open?: boolean } = {}) =>
  part(new THREE.CylinderGeometry(o.top ?? r, r, h, o.seg ?? 10, 1, o.open ?? false), color, at(x, y, z, o), 0.1, seed);
const ball = (r: number, x: number, y: number, z: number, color: string, seed: number, o: Move & { seg?: number } = {}) =>
  part(new THREE.SphereGeometry(r, o.seg ?? 12, Math.max(6, (o.seg ?? 12) - 4)), color, at(x, y, z, o), 0.08, seed);
const box = (w: number, h: number, d: number, x: number, y: number, z: number, color: string, seed: number, o: Move = {}) =>
  part(new THREE.BoxGeometry(w, h, d), color, at(x, y, z, o), 0.1, seed);
const cone = (r: number, h: number, x: number, y: number, z: number, color: string, seed: number, o: Move & { seg?: number } = {}) =>
  part(new THREE.ConeGeometry(r, h, o.seg ?? 10), color, at(x, y, z, o), 0.1, seed);
const ring = (r: number, tube: number, x: number, y: number, z: number, color: string, seed: number, o: Move & { arc?: number } = {}) =>
  part(new THREE.TorusGeometry(r, tube, 6, 24, o.arc ?? TAU), color, at(x, y, z, o), 0.08, seed);

/** A thin rod between two points. */
function stick(from: THREE.Vector3, to: THREE.Vector3, radius: number, color: string, seed: number): THREE.BufferGeometry {
  const direction = to.clone().sub(from);
  const length = direction.length();
  const middle = from.clone().add(to).multiplyScalar(0.5);
  const matrix = new THREE.Matrix4().compose(middle, new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), direction.normalize()), new THREE.Vector3(1, 1, 1));
  return part(new THREE.CylinderGeometry(radius, radius, length, 5), color, matrix, 0.05, seed);
}

/** A sphere or other geometry painted by where each face is (beach-ball sectors, umbrella panels). */
function painted(geometry: THREE.BufferGeometry, colorOf: (x: number, y: number, z: number) => string): THREE.BufferGeometry {
  const flat = geometry.index ? geometry.toNonIndexed() : geometry;
  const position = flat.attributes.position as THREE.BufferAttribute;
  const colors = new Float32Array(position.count * 3);
  const tint = new THREE.Color();
  for (let i = 0; i < position.count; i += 3) {
    const x = (position.getX(i) + position.getX(i + 1) + position.getX(i + 2)) / 3;
    const y = (position.getY(i) + position.getY(i + 1) + position.getY(i + 2)) / 3;
    const z = (position.getZ(i) + position.getZ(i + 1) + position.getZ(i + 2)) / 3;
    tint.set(colorOf(x, y, z));
    for (let j = 0; j < 3; j += 1) colors.set([tint.r, tint.g, tint.b], (i + j) * 3);
  }
  flat.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  return flat;
}
const sector = (x: number, z: number, count: number) => Math.floor((((Math.atan2(x, z) + Math.PI) / TAU) * count) % count);

const solid = (double = false) => new THREE.MeshLambertMaterial({ vertexColors: true, side: double ? THREE.DoubleSide : THREE.FrontSide });
const meshOf = (geometry: THREE.BufferGeometry, double = false): THREE.Mesh => {
  const mesh = new THREE.Mesh(geometry, solid(double));
  mesh.castShadow = true;
  return mesh;
};

// ---------------------------------------------------------------------------------------------------------------------
// In the hand

/**
 * How an item sits in the hand and floats on a step. `tilt` is how far the item leans from upright towards the front (the
 * hero holds it a little in front of him); `display` is how much bigger than in the hand it is shown on a step. In the
 * hand, `handTilt` replaces `tilt` and `roll` leans the item sideways, away from the hero, so a long thing is seen from the
 * side by the camera in front instead of end-on.
 */
export type Hold = { tilt: number; handTilt?: number; roll?: number; spin?: number; x?: number; y?: number; z?: number; display: number; center: number };
export type Held = { object: THREE.Group; hold: Hold };

type Builder = () => { geometry: THREE.BufferGeometry; double?: boolean; extra?: THREE.Object3D[]; hold: Hold };

const HAND: Record<KeyOf<"hand">, Builder> = {
  stick: () => ({
    geometry: merge([
      cyl(0.03, 0.78, 0, 0.27, 0, "#8a5a2b", 1, { top: 0.021, seg: 8 }),
      cyl(0.018, 0.2, 0.065, 0.42, 0, "#8a5a2b", 2, { top: 0.011, seg: 6, rz: -0.9 }),
      cyl(0.034, 0.07, 0, 0.02, 0, "#5a3a1d", 3, { seg: 8 }),
      ball(0.03, 0.02, 0.665, 0, "#6fbf4a", 4, { sx: 1.7, sy: 0.55, rz: 0.4 })
    ]),
    hold: { tilt: 0.6, display: 1.15, center: 0.28 }
  }),
  apple: () => ({
    geometry: merge([
      ball(0.08, 0, 0.078, 0, "#e23b3b", 1, { sy: 0.93, seg: 14 }),
      ball(0.034, 0.03, 0.04, 0.05, "#f26a6a", 2, { sy: 0.8, seg: 8 }),
      cyl(0.008, 0.05, 0, 0.162, 0, "#6b4423", 3, { seg: 5 }),
      ball(0.03, 0.035, 0.17, 0, "#58b947", 4, { sx: 1.7, sy: 0.45, sz: 0.9, rz: 0.4, seg: 8 })
    ]),
    hold: { tilt: 0.3, y: 0.02, display: 2.8, center: 0.08 }
  }),
  ball: () => ({
    geometry: (() => {
      const sphere = painted(new THREE.SphereGeometry(0.11, 18, 12), (x, _y, z) => ["#ffc83d", "#ffffff", "#3b82e6"][sector(x, z, 6) % 3]);
      sphere.translate(0, 0.11, 0);
      return sphere;
    })(),
    hold: { tilt: 0.1, y: 0.02, display: 2.0, center: 0.11 }
  }),
  icecream: () => ({
    geometry: merge([
      cone(0.052, 0.2, 0, 0.05, 0, "#d9a05b", 1, { rx: Math.PI }),
      ball(0.07, 0, 0.2, 0, "#ff9ec4", 2, { sy: 0.9, seg: 12 }),
      ball(0.058, 0, 0.29, 0, "#fff0c4", 3, { seg: 12 }),
      ball(0.022, 0.012, 0.355, 0, "#e53935", 4, { seg: 8 })
    ]),
    hold: { tilt: 0.25, display: 2.3, center: 0.18 }
  }),
  flower: () => {
    const head = merge([
      ...Array.from({ length: 9 }, (_, i) => ball(0.028, Math.cos((i / 9) * TAU) * 0.06, 0, Math.sin((i / 9) * TAU) * 0.06, "#ffffff", 20 + i, { sx: 2.1, sy: 0.45, sz: 0.85, ry: -(i / 9) * TAU, seg: 8 })),
      ball(0.034, 0, 0.012, 0, "#ffc107", 40, { seg: 10 })
    ]);
    head.rotateX(0.7);
    head.translate(0, 0.36, 0);
    return {
      geometry: merge([
        cyl(0.012, 0.44, 0, 0.13, 0, "#4caf50", 1, { seg: 5 }),
        ball(0.04, 0.035, 0.07, 0, "#4caf50", 2, { sx: 1.9, sy: 0.4, sz: 0.9, rz: 0.5, seg: 8 }),
        ball(0.036, -0.03, 0.15, 0, "#58b947", 3, { sx: 1.9, sy: 0.4, sz: 0.9, rz: -0.5, seg: 8 }),
        head
      ]),
      hold: { tilt: 0.3, display: 2.0, center: 0.24 }
    };
  },
  umbrella: () => ({
    double: true,
    geometry: merge([
      cyl(0.013, 0.92, 0, 0.36, 0, "#5a4632", 1, { seg: 6 }),
      cyl(0.017, 0.1, 0.045, -0.1, 0, "#5a4632", 2, { seg: 6, rz: Math.PI / 2 }),
      ball(0.022, 0.09, -0.1, 0, "#5a4632", 3, { seg: 6 }),
      (() => {
        const dome = painted(new THREE.SphereGeometry(0.46, 24, 8, 0, TAU, 0, Math.PI / 2), (x, _y, z) => (sector(x, z, 8) % 2 === 0 ? "#e8453c" : "#fff6ee"));
        dome.scale(1, 0.55, 1);
        dome.translate(0, 0.78, 0);
        return dome;
      })(),
      ball(0.022, 0, 1.04, 0, "#ffd54a", 5, { seg: 6 })
    ]),
    hold: { tilt: 0.12, display: 0.85, center: 0.5 }
  }),
  lantern: () => ({
    geometry: merge([
      ring(0.04, 0.008, 0, 0.04, 0, "#6b5a3a", 1),
      cone(0.1, 0.08, 0, -0.07, 0, "#5a4630", 2, { seg: 4, ry: Math.PI / 4 }),
      box(0.16, 0.02, 0.16, 0, -0.115, 0, "#5a4630", 3),
      ...[[-1, -1], [-1, 1], [1, -1], [1, 1]].map(([sx, sz], i) => cyl(0.009, 0.2, sx * 0.07, -0.225, sz * 0.07, "#5a4630", 10 + i, { seg: 5 })),
      box(0.16, 0.03, 0.16, 0, -0.34, 0, "#4a3a28", 4)
    ]),
    extra: (() => {
      const glass = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.19, 0.12), new THREE.MeshBasicMaterial({ color: "#ffd86b" }));
      glass.position.y = -0.225;
      const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: textures.glowTexture(), color: "#ffcf5a", transparent: true, opacity: 0.75, blending: THREE.AdditiveBlending, depthWrite: false }));
      glow.scale.setScalar(0.62);
      glow.position.y = -0.225;
      return [glass, glow];
    })(),
    hold: { tilt: 0, display: 1.7, center: -0.2 }
  }),
  book: () => ({
    geometry: merge([
      box(0.2, 0.012, 0.27, 0, 0.006, 0, "#3b6fd4", 1),
      box(0.186, 0.03, 0.256, 0.004, 0.027, 0, "#fff6dc", 2),
      box(0.2, 0.012, 0.27, 0, 0.048, 0, "#3b6fd4", 3),
      box(0.014, 0.054, 0.27, -0.1, 0.027, 0, "#2c53a8", 4),
      box(0.12, 0.004, 0.034, 0.01, 0.055, 0.06, "#ffd54a", 5),
      ball(0.018, 0.01, 0.056, -0.03, "#ffd54a", 6, { sy: 0.3, seg: 8 })
    ]),
    hold: { tilt: 0.4, y: 0.03, display: 1.7, center: 0.03 }
  }),
  flute: () => {
    const geometry = merge([
      cyl(0.021, 0.5, 0, 0.25, 0, "#e0b45e", 1, { seg: 8 }),
      ...[0.14, 0.205, 0.27, 0.335, 0.4].map((y, i) => cyl(0.011, 0.007, 0, y, 0.02, "#3a2a1a", 10 + i, { seg: 6, rx: Math.PI / 2 })),
      ring(0.023, 0.006, 0, 0.04, 0, "#ffd54a", 2, { rx: Math.PI / 2 }),
      ring(0.023, 0.006, 0, 0.46, 0, "#ffd54a", 3, { rx: Math.PI / 2 }),
      ball(0.013, 0, 0.485, 0.015, "#3a2a1a", 4, { seg: 6 })
    ]);
    geometry.translate(0, -0.05, 0);
    return { geometry, hold: { tilt: 1.35, handTilt: 0.1, roll: 1.05, display: 1.8, center: 0.2 } };
  },
  sword: () => ({
    geometry: merge([
      cyl(0.02, 0.17, 0, -0.02, 0, "#5a3a1d", 1, { seg: 8 }),
      ball(0.032, 0, -0.115, 0, "#d6a62e", 2, { seg: 8 }),
      box(0.24, 0.04, 0.05, 0, 0.085, 0, "#8a5a2b", 3),
      box(0.075, 0.5, 0.022, 0, 0.36, 0, "#d8b878", 4),
      box(0.012, 0.5, 0.026, 0, 0.36, 0, "#efd49a", 5),
      cone(0.0375, 0.11, 0, 0.665, 0, "#d8b878", 6, { seg: 4, sz: 0.3 })
    ]),
    hold: { tilt: 0.85, handTilt: -0.3, roll: 0.4, display: 1.1, center: 0.3 }
  }),
  rod: () => {
    const tilt = 1.0;
    // The line hangs straight down whatever way the rod leans: that direction in the rod's own axes.
    const down = new THREE.Vector3(0, -Math.cos(tilt), Math.sin(tilt));
    const tip = new THREE.Vector3(0, 1.07, 0);
    const end = tip.clone().add(down.clone().multiplyScalar(0.5));
    return {
      geometry: merge([
        cyl(0.025, 0.22, 0, -0.04, 0, "#c9833a", 1, { seg: 8 }),
        cyl(0.03, 0.035, 0.034, 0.09, 0, "#9aa3b2", 2, { seg: 8, rz: Math.PI / 2 }),
        cyl(0.016, 1.0, 0, 0.57, 0, "#5a4a2a", 3, { top: 0.005, seg: 6 }),
        stick(tip, end, 0.003, "#f2f2f2", 4),
        ball(0.034, end.x, end.y - 0.01, end.z, "#ff4d4d", 5, { seg: 8 }),
        ball(0.03, end.x, end.y - 0.04, end.z, "#ffffff", 6, { seg: 8 })
      ]),
      hold: { tilt, display: 0.95, center: 0.5 }
    };
  },
  ukulele: () => {
    const geometry = merge([
      ball(0.115, 0, 0.11, 0, "#e3a652", 1, { sy: 1.05, sz: 0.38, seg: 16 }),
      ball(0.085, 0, 0.26, 0, "#e3a652", 2, { sz: 0.4, seg: 14 }),
      cyl(0.03, 0.012, 0, 0.15, 0.045, "#3a2412", 3, { seg: 12, rx: Math.PI / 2 }),
      box(0.08, 0.014, 0.012, 0, 0.055, 0.05, "#5a3a1d", 4),
      box(0.042, 0.36, 0.03, 0, 0.5, 0, "#6b4423", 5),
      box(0.036, 0.3, 0.008, 0, 0.5, 0.019, "#3a2412", 6),
      box(0.064, 0.09, 0.026, 0, 0.745, 0, "#6b4423", 7),
      ...[[-1, 0.725], [-1, 0.765], [1, 0.725], [1, 0.765]].map(([side, y], i) => ball(0.011, side * 0.042, y, 0, "#e8e8f0", 10 + i, { seg: 6 })),
      box(0.003, 0.66, 0.003, -0.009, 0.38, 0.052, "#f4f4f4", 20),
      box(0.003, 0.66, 0.003, 0.009, 0.38, 0.052, "#f4f4f4", 21)
    ]);
    geometry.translate(0, -0.12, 0);
    return { geometry, hold: { tilt: 0.95, handTilt: -0.35, roll: 0.5, x: -0.04, display: 1.25, center: 0.27 } };
  }
};

/** A hand item as the hero holds it: the group has its grip at the origin and points along +y. */
export function buildHeld(key: string): Held | null {
  const builder = (HAND as Record<string, Builder | undefined>)[key];
  if (!builder) return null;
  const made = builder();
  const object = new THREE.Group();
  object.add(meshOf(made.geometry, made.double));
  for (const extra of made.extra ?? []) object.add(extra);
  return { object, hold: made.hold };
}

// ---------------------------------------------------------------------------------------------------------------------
// On the head (modelled around the middle of the head; the skull has a radius of 0.18)

type HatBuilder = () => { geometry: THREE.BufferGeometry };

const onCone = (radiusAtBase: number, base: number, height: number, y: number, angle: number): [number, number, number] => {
  const radius = radiusAtBase * (1 - (y - base) / height) + 0.006;
  return [Math.sin(angle) * radius, y, Math.cos(angle) * radius];
};

const HATS: Record<KeyOf<"hat">, HatBuilder> = {
  cap: () => ({
    geometry: merge([
      part(new THREE.SphereGeometry(0.205, 22, 12, 0, TAU, 0, Math.PI * 0.55), "#d9363e", at(0, 0.0, -0.005, { rx: -0.12 }), 0.06, 1),
      part(new THREE.CylinderGeometry(0.19, 0.19, 0.014, 18, 1, false, -Math.PI / 2, Math.PI), "#b72a31", at(0, 0.075, 0.1, { rx: 0.14 }), 0.06, 2),
      ball(0.02, 0, 0.205, -0.01, "#ffffff", 3, { seg: 8 })
    ])
  }),
  beanie: () => ({
    geometry: merge([
      part(new THREE.SphereGeometry(0.205, 20, 12, 0, TAU, 0, Math.PI * 0.58), "#4a86e8", at(0, 0.0, 0, { rx: -0.1 }), 0.06, 1),
      ring(0.195, 0.036, 0, 0.07, -0.012, "#7aa8f0", 2, { rx: Math.PI / 2 - 0.1 }),
      ball(0.062, 0, 0.218, -0.03, "#ffffff", 3, { seg: 10 })
    ])
  }),
  panama: () => ({
    geometry: merge([
      cyl(0.3, 0.014, 0, 0.07, 0, "#e8cf8e", 1, { seg: 26 }),
      cyl(0.165, 0.14, 0, 0.145, 0, "#ecd596", 2, { top: 0.145, seg: 22 }),
      ring(0.166, 0.014, 0, 0.1, 0, "#c0392b", 3, { rx: Math.PI / 2 })
    ])
  }),
  headphones: () => ({
    geometry: merge([
      ring(0.2, 0.014, 0, 0.0, 0, "#3a3d5c", 1, { arc: Math.PI }),
      cyl(0.062, 0.05, -0.207, -0.01, 0, "#3a3d5c", 2, { seg: 14, rz: Math.PI / 2 }),
      cyl(0.062, 0.05, 0.207, -0.01, 0, "#3a3d5c", 3, { seg: 14, rz: Math.PI / 2 }),
      cyl(0.052, 0.02, -0.183, -0.01, 0, "#ff6b81", 4, { seg: 14, rz: Math.PI / 2 }),
      cyl(0.052, 0.02, 0.183, -0.01, 0, "#ff6b81", 5, { seg: 14, rz: Math.PI / 2 })
    ])
  }),
  crown: () => ({
    geometry: merge([
      cyl(0.155, 0.075, 0, 0.2, 0, "#ffd54a", 1, { top: 0.17, seg: 20, open: true }),
      ...Array.from({ length: 5 }, (_, i) => cone(0.034, 0.12, Math.sin((i / 5) * TAU) * 0.163, 0.3, Math.cos((i / 5) * TAU) * 0.163, "#ffd54a", 10 + i, { seg: 4 })),
      ...Array.from({ length: 5 }, (_, i) => ball(0.017, Math.sin((i / 5) * TAU) * 0.166, 0.2, Math.cos((i / 5) * TAU) * 0.166, ["#e53935", "#2f80ed", "#43a047", "#e53935", "#2f80ed"][i], 20 + i, { seg: 8 })),
      ...Array.from({ length: 5 }, (_, i) => ball(0.014, Math.sin((i / 5) * TAU) * 0.163, 0.365, Math.cos((i / 5) * TAU) * 0.163, "#ffffff", 30 + i, { seg: 6 }))
    ])
  }),
  wizard: () => ({
    geometry: merge([
      cyl(0.3, 0.012, 0, 0.08, 0, "#3b3f9e", 1, { seg: 26 }),
      cone(0.17, 0.36, 0, 0.26, 0, "#4a4fc4", 2, { seg: 18 }),
      cone(0.085, 0.26, 0, 0.5, -0.07, "#4a4fc4", 3, { seg: 14, rx: -0.5 }),
      ring(0.168, 0.014, 0, 0.1, 0, "#ffd54a", 4, { rx: Math.PI / 2 }),
      ...[[0.12, 0.3, 1.0], [0.2, 4.1, 1.0], [0.28, 2.2, 0.9]].map(([y, angle, size], i) => {
        const [x, py, z] = onCone(0.17, 0.08, 0.36, y, angle);
        return ball(0.018 * size, x, py, z, "#ffd54a", 10 + i, { seg: 6 });
      })
    ])
  })
};

export function buildHat(key: string): THREE.Group | null {
  const builder = (HATS as Record<string, HatBuilder | undefined>)[key];
  if (!builder) return null;
  const made = builder();
  const object = new THREE.Group();
  object.add(meshOf(made.geometry, true));
  return object;
}

// ---------------------------------------------------------------------------------------------------------------------
// On the body: a colour for the shirt and a few details on the torso (the torso is a capsule at y 0.64, front towards +z)

export type TopLook = { color: string; details: THREE.Group | null };
type TopBuilder = { color: string; details?: () => THREE.BufferGeometry };

const TOPS: Record<KeyOf<"top">, TopBuilder> = {
  tee: {
    color: "#f4f6ff",
    details: () => merge([0.5, 0.57, 0.64, 0.71, 0.78].map((y, i) => ring(0.165, 0.014, 0, y, 0, "#2f6fdc", i + 1, { rx: Math.PI / 2, sx: 1.05, sy: 0.86 })))
  },
  jacket: {
    color: "#d94a4a",
    details: () => merge([
      box(0.014, 0.3, 0.01, 0, 0.64, 0.139, "#e8e8ee", 1),
      ring(0.1, 0.026, 0, 0.9, 0, "#b73a3a", 2, { rx: Math.PI / 2 }),
      ring(0.166, 0.02, 0, 0.45, 0, "#b73a3a", 3, { rx: Math.PI / 2, sx: 1.05, sy: 0.86 }),
      box(0.045, 0.05, 0.012, -0.075, 0.56, 0.134, "#b73a3a", 4),
      box(0.045, 0.05, 0.012, 0.075, 0.56, 0.134, "#b73a3a", 5)
    ])
  },
  hoodie: {
    color: "#3ea66b",
    details: () => merge([
      ball(0.12, 0, 0.88, -0.09, "#2f8a56", 1, { sy: 0.8, sz: 0.8, seg: 10 }),
      box(0.16, 0.07, 0.014, 0, 0.5, 0.137, "#2f8a56", 2),
      cyl(0.005, 0.12, -0.035, 0.8, 0.145, "#ffffff", 3, { seg: 5 }),
      cyl(0.005, 0.12, 0.035, 0.8, 0.145, "#ffffff", 4, { seg: 5 }),
      ring(0.1, 0.022, 0, 0.91, 0.01, "#2f8a56", 5, { rx: Math.PI / 2 })
    ])
  },
  raincoat: {
    color: "#ffcf3d",
    details: () => merge([
      ...[0.76, 0.66, 0.56].map((y, i) => ball(0.016, 0, y, 0.14, "#3a3a4a", i + 1, { seg: 6 })),
      ball(0.12, 0, 0.88, -0.09, "#f0b81f", 4, { sy: 0.8, sz: 0.8, seg: 10 }),
      ring(0.1, 0.022, 0, 0.91, 0.01, "#f0b81f", 5, { rx: Math.PI / 2 }),
      ring(0.166, 0.02, 0, 0.42, 0, "#f0b81f", 6, { rx: Math.PI / 2, sx: 1.05, sy: 0.86 })
    ])
  },
  shirt: {
    color: "#8e5bd9",
    details: () => merge([
      cone(0.04, 0.07, -0.045, 0.9, 0.1, "#ffffff", 1, { seg: 3, rz: 0.9, rx: 0.5 }),
      cone(0.04, 0.07, 0.045, 0.9, 0.1, "#ffffff", 2, { seg: 3, rz: -0.9, rx: 0.5 }),
      ...[0.78, 0.68, 0.58].map((y, i) => ball(0.014, 0, y, 0.141, "#ffffff", 10 + i, { seg: 6 })),
      cone(0.028, 0.05, -0.03, 0.86, 0.15, "#ff6fa5", 20, { seg: 3, rz: Math.PI / 2 }),
      cone(0.028, 0.05, 0.03, 0.86, 0.15, "#ff6fa5", 21, { seg: 3, rz: -Math.PI / 2 }),
      ball(0.014, 0, 0.86, 0.152, "#ff6fa5", 22, { seg: 6 })
    ])
  }
};

export function buildTop(key: string): TopLook | null {
  const top = (TOPS as Record<string, TopBuilder | undefined>)[key];
  if (!top) return null;
  let details: THREE.Group | null = null;
  if (top.details) {
    details = new THREE.Group();
    details.add(meshOf(top.details()));
  }
  return { color: top.color, details };
}

/** A shirt on its own, shown on a step or in a picture: a torso with sleeves in the colour and the details. */
function buildTopPreview(key: string): THREE.Group | null {
  const top = buildTop(key);
  if (!top) return null;
  const group = new THREE.Group();
  const cloth = new THREE.MeshLambertMaterial({ color: top.color });
  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.16, 0.22, 6, 14), cloth);
  torso.scale.set(1.05, 1, 0.86);
  torso.position.y = 0.64;
  torso.castShadow = true;
  group.add(torso);
  for (const side of [-1, 1]) {
    const sleeve = new THREE.Mesh(new THREE.CapsuleGeometry(0.052, 0.16, 4, 10), cloth);
    sleeve.position.set(side * 0.3, 0.72, 0);
    sleeve.rotation.z = side * 0.6;
    group.add(sleeve);
  }
  if (top.details) group.add(top.details);
  group.position.y = -0.64;
  const wrap = new THREE.Group();
  wrap.add(group);
  return wrap;
}

// ---------------------------------------------------------------------------------------------------------------------
// Lying on a step, floating in the air

export type Display = { object: THREE.Group; display: number; tilt: number };

/** Any item as a thing on its own, centred on its middle: what lies on a step and what the backpack's pictures show. */
export function buildDisplay(key: string): Display | null {
  const item = trailItem(key);
  if (!item) return null;
  if (item.slot === "hand") {
    const held = buildHeld(key);
    if (!held) return null;
    const wrap = new THREE.Group();
    held.object.position.y = -held.hold.center;
    wrap.add(held.object);
    return { object: wrap, display: held.hold.display, tilt: held.hold.tilt };
  }
  if (item.slot === "hat") {
    const hat = buildHat(key);
    if (!hat) return null;
    const wrap = new THREE.Group();
    hat.position.y = -0.14;
    wrap.add(hat);
    return { object: wrap, display: 2.0, tilt: 0 };
  }
  const preview = buildTopPreview(key);
  return preview ? { object: preview, display: 1.5, tilt: 0 } : null;
}

/** The colour of the glow around a find: the common ones are warm, the rarer ones cool and then violet. */
export const rarityColor = (key: string): string => {
  const level = trailItem(key)?.minLevel ?? 0;
  return level <= 1 ? "#ffe08a" : level <= 4 ? "#8fe0ff" : "#d7a8ff";
};

// ---------------------------------------------------------------------------------------------------------------------
// Pictures of the items for the backpack: drawn once by a small renderer of their own, so the main scene is left alone

/** PNG pictures (data URLs) of the given items, or {} when this device cannot make them (the backpack then shows plain emoji). */
export function renderItemIcons(keys: readonly string[], size = 112): Record<string, string> {
  const result: Record<string, string> = {};
  let renderer: THREE.WebGLRenderer | null = null;
  try {
    renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true, preserveDrawingBuffer: true });
  } catch {
    return result;
  }
  try {
    renderer.setPixelRatio(1);
    renderer.setSize(size, size, false);
    renderer.setClearColor(0x000000, 0);
    const scene = new THREE.Scene();
    scene.add(new THREE.HemisphereLight("#ffffff", "#9aa6d6", 1.6));
    const sun = new THREE.DirectionalLight("#fff4e0", 2.2);
    sun.position.set(2.5, 4, 3);
    scene.add(sun);
    const camera = new THREE.PerspectiveCamera(28, 1, 0.05, 20);
    const box3 = new THREE.Box3();
    const centre = new THREE.Vector3();
    const dimensions = new THREE.Vector3();
    for (const key of keys) {
      const display = buildDisplay(key);
      if (!display) continue;
      const stand = new THREE.Group();
      display.object.rotation.x = display.tilt * 0.6;
      stand.add(display.object);
      stand.rotation.y = -0.6;
      scene.add(stand);
      stand.updateMatrixWorld(true);
      box3.setFromObject(stand);
      box3.getCenter(centre);
      box3.getSize(dimensions);
      const radius = Math.max(0.08, dimensions.length() * 0.5);
      const distance = radius / Math.sin((camera.fov * Math.PI) / 360) * 1.02;
      camera.position.copy(centre).add(new THREE.Vector3(0.45, 0.4, 1).normalize().multiplyScalar(distance));
      camera.lookAt(centre);
      camera.updateProjectionMatrix();
      renderer.render(scene, camera);
      try { result[key] = renderer.domElement.toDataURL("image/png"); } catch { /* a tainted or lost canvas: no picture */ }
      scene.remove(stand);
      disposeScene(stand);
    }
  } finally {
    renderer.dispose();
    renderer.forceContextLoss();
  }
  return result;
}
