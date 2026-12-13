import * as T from "three";
import { groveSpot, mulberry32 } from "@/lib/trailScene";
import { hitArea } from "./trailProps";
import { glowTexture } from "./trailTextures";
import { matrixAt, merge, part, type Kit } from "./trailWorld";

/** The hollow and its resident share a single material. Only the resident and pollen move. */
export function buildGrove(kit: Kit, pickables: T.Object3D[], open: boolean) {
  const tier = kit.layout.tiers[kit.focus].tier;
  const { x, z } = groveSpot(tier);
  const root = new T.Group();
  root.position.set(x, tier.y, z);
  kit.scene.add(root);
  kit.avoid[kit.focus].push({ x, z, r: 2.15 });
  kit.blockers[kit.focus].push({ x, z: z - (open ? 1.05 : 0), r: open ? 0.48 : 0.91 });
  const hit = hitArea(new T.BoxGeometry(2.85, 2.65, 1.65), { kind: "grove" });
  hit.position.y = 1.3;
  root.add(hit);
  pickables.push(hit);

  const random = mulberry32(519);
  const sphere = new T.SphereGeometry(1, 12, 8);
  const leaf = new T.IcosahedronGeometry(1, 0);
  const bark = new T.IcosahedronGeometry(1, 1);
  const paint = new T.MeshLambertMaterial({ vertexColors: true });
  const parts: T.BufferGeometry[] = [];
  function oval(
    c: string,
    a: number,
    b: number,
    d: number,
    w: number,
    h: number,
    l: number,
    roll = 0,
    shape: T.BufferGeometry = sphere,
  ) {
    parts.push(part(shape, c, matrixAt(a, b, d, w, h, l, 0, 0, roll), shape === sphere ? 0 : 0.15));
  }
  function bake() {
    const mesh = new T.Mesh(merge(parts.splice(0)), paint);
    mesh.castShadow = mesh.receiveShadow = true;
    root.add(mesh);
    return mesh;
  }
  function vine(c: string, radius: number, points: number[][]) {
    const curve = new T.CatmullRomCurve3(points.map(([a, b, d]) => new T.Vector3(a, b, d)));
    parts.push(part(new T.TubeGeometry(curve, 14, radius, 6), c));
  }

  // A honey-coloured recess with a double arch of twisted wood.
  oval("#477849", 0, 0.02, 0, 1.56, 0.13, 1.04);
  oval(open ? "#f8c575" : "#79503e", 0, 0.72, -0.72, 1.08, 1.36, 0.37);
  for (const s of [-1, 1]) {
    oval("#76412c", s, 1, -0.52, 0.48, 1.55, 0.65, s * 0.14, bark);
    vine("#a76237", 0.17, [
      [s * 1.48, 0, 0.4],
      [s * 0.97, 0.54, 0],
      [s * 0.88, 1.47, -0.14],
      [0, 2.1, -0.2],
    ]);
    vine("#4a8739", 0.065, [
      [s * 1.38, 0, 0.55],
      [s * 1.15, 0.6, 0.1],
      [s * 1.28, 1.45, -0.09],
      [s * 0.56, 2, 0],
    ]);
    for (let j = 0; j < 7; j++) {
      const t = j / 7;
      oval(
        j % 2 ? "#96cc45" : "#418e54",
        s * (1.12 + 0.12 * Math.sin(j)),
        0.4 + 1.6 * t,
        0.18,
        0.12,
        0.25,
        0.09,
        s * (j % 2 ? 1 : -1),
        leaf,
      );
    }
    for (let j = 0; j < 3; j++) {
      const u = s * (0.89 + j * 0.26),
        h = 0.16 + random() * 0.22;
      oval("#ffebc1", u, h * 0.55, 0.54, 0.058, h * 0.56, 0.058);
      oval("#ed633d", u, h, 0.54, 0.16, 0.11, 0.16);
      oval("#fff6d2", u + 0.05, h + 0.05, 0.66, 0.035, 0.035, 0.03);
    }
  }
  for (let i = 0; i < 24; i++) {
    const a = i * 2.4,
      r = random();
    oval(
      ["#287554", "#489442", "#83b93e", "#bdd956"][Math.floor(i / 6)],
      Math.sin(a) * (1.26 - r * 0.45),
      2.13 + i * 0.044,
      Math.cos(a) * 0.46 - 0.39,
      0.61 + r * 0.42,
      0.36 + r * 0.29,
      0.68,
      a,
      bark,
    );
  }
  for (let i = 0; i < 25; i++) {
    const a = i * 2.4,
      u = Math.sin(a) * 1.44;
    oval(i % 3 ? "#78aa3f" : "#ced84e", u, 0.12, Math.cos(a) * 0.76, 0.09, 0.2, 0.09, a, leaf);
  }
  if (!open) {
    for (const s of [-1, 1]) {
      vine("#683930", 0.117, [
        [s, 0, 0.21],
        [s * 0.43, 0.68, 0.12],
        [s * 0.52, 1.21, 0.12],
        [-s * 0.57, 1.89, 0],
      ]);
      vine("#c17c43", 0.062, [
        [s, 0.42, 0.25],
        [s * 0.73, 0.92, 0.2],
        [-s * 0.52, 1.38, 0.23],
        [-s, 1.72, 0],
      ]);
    }
  } else {
    for (let i = 0; i < 4; i++) oval("#ffdc93", i * 0.34, 0.12, 0.15 + i * 0.13, 0.24, 0.065, 0.31, 0, bark);
    for (let i = 0; i < 5; i++) {
      const a = i * Math.PI * 0.4;
      oval("#fff4d8", Math.sin(a) * 0.18, 2.04 + Math.cos(a) * 0.18, 0.3, 0.128, 0.19, 0.09, -a);
    }
    oval("#ffb322", 0, 2.04, 0.42, 0.126, 0.126, 0.068);
  }
  const fx = open ? -0.83 : 0;
  oval("#375637", fx, 0.15, 0.57, 0.54, 0.026, 0.31);
  bake();

  // Mossy has a seed-shaped body, leaf ears and a sprout.
  oval("#72c04c", 0, 0.52, 0, 0.526, 0.56, 0.43);
  oval("#fff1b6", 0, 0.48, 0.25, 0.455, 0.417, 0.208);
  for (const s of [-1, 1]) {
    oval("#35865b", s * 0.36, 0.92, 0, 0.16, 0.33, 0.11, -s * 0.68);
    oval("#377454", s * 0.24, 0.075, 0.12, 0.16, 0.09, 0.18);
    oval("#9cdb47", s * 0.46, open ? 0.65 : 0.35, 0.23, 0.108, 0.19, 0.112, -s * (open ? 0.72 : -0.56));
    oval("#ff917c", s * 0.3, 0.41, 0.408, 0.082, 0.042, 0.023);
    oval("#b2e441", s * 0.14, 1.17, 0, 0.087, 0.21, 0.064, -s * 1.14);
    oval("#533735", s * 0.186, 0.754, 0.397, 0.08, 0.019, 0.025, open ? 0 : -s * 0.35);
  }
  vine("#532c32", 0.018, [
    [-0.077, 0.394, 0.46],
    [0, open ? 0.337 : 0.428, 0.46],
    [0.077, 0.394, 0.46],
  ]);
  const body = bake();
  for (const s of [-1, 1]) {
    oval("#302032", s * 0.187, 0, 0.438, 0.083, 0.109, 0.046);
    oval("#fffafa", s * 0.187 - 0.018, 0.037, 0.482, 0.029, 0.032, 0.015);
  }
  const eyes = bake();
  body.add(eyes);
  eyes.position.y = 0.567;
  const light = new T.Sprite(
    new T.SpriteMaterial({
      map: glowTexture(),
      color: 0xffba39,
      transparent: true,
      depthWrite: false,
      blending: T.AdditiveBlending,
    }),
  );
  light.position.set(0, 1, -0.13);
  light.scale.setScalar(open ? 3 : 1.55);
  root.add(light);
  const pollen = new T.BufferGeometry();
  pollen.setAttribute(
    "position",
    new T.Float32BufferAttribute(
      Array.from({ length: 18 }, () => [random() * 3 - 1.5, random() * 2.2, random() * 0.58 + 0.28]).flat(),
      3,
    ),
  );
  const flecks = new T.Points(
    pollen,
    new T.PointsMaterial({ color: 0xffef99, size: 0.094, map: light.material.map, transparent: true, depthWrite: false }),
  );
  root.add(flecks);
  let elapsed = Infinity;
  kit.updaters.push((dt, time) => {
    elapsed += dt;
    const t = kit.quality.reduced ? 0 : time;
    const leap = open && elapsed < 0.7 ? Math.sin((Math.PI * elapsed) / 0.7) : 0;
    body.position.set(fx, 0.18 + leap * 0.35, 0.63);
    body.scale.y = 1 + 0.028 * Math.sin(t * 3);
    body.rotation.z = 0.062 * Math.sin(t * 1.9);
    eyes.scale.y = Math.min(1, Math.abs(((t + 1) % 3.7) - 1.85) * 11);
    flecks.position.y = 0.15 * Math.sin(t * 1.6);
    light.material.opacity = 0.6 + 0.09 * Math.sin(t * 2);
  });
  return {
    x,
    z,
    y: tier.y,
    greet: () => {
      if (!kit.quality.reduced && elapsed > 1) elapsed = 0;
    },
  };
}
