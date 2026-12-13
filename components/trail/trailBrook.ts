import { encounter, frogPose } from "@/lib/world/wildlife";
import { springWater } from "@/lib/world/water";
import * as T from "three";
import { brookSpot, trailTraits } from "@/lib/trailScene";
import { hitArea } from "./trailProps";
import { matrixAt, merge, part, type Kit } from "./trailWorld";

/** Static details are baked into one coloured mesh per moving assembly. */
export function buildBrook(kit: Kit, pickables: T.Object3D[], owner: string, open: boolean) {
  const tier = kit.layout.tiers[kit.focus].tier;
  const { x, z } = brookSpot(tier);
  const { species, hue, size } = trailTraits(owner, "brook");
  const root = new T.Group();
  root.position.set(x, tier.y, z);
  kit.scene.add(root);
  kit.avoid[kit.focus].push({ x, z, r: 2.45 });
  // The hero approaches the near bank. Only the small friend jumps the stones.
  kit.blockers[kit.focus].push({ x, z, r: 1.15 });

  const sphere = new T.SphereGeometry(1, 14, 10);
  const rock = new T.IcosahedronGeometry(1, 0);
  const cylinder = new T.CylinderGeometry(1, 1, 2, 12);
  const pieces: T.BufferGeometry[] = [];
  const paint = new T.MeshLambertMaterial({ vertexColors: true });
  const group = () => {
    const mesh = new T.Mesh(merge(pieces.splice(0)), paint);
    mesh.receiveShadow = true;
    root.add(mesh);
    return mesh;
  };
  const oval = (color: string, px: number, py: number, pz: number, w: number, h: number, d: number, roll = 0) =>
    pieces.push(part(sphere, color, matrixAt(px, py, pz, w, h, d, 0, 0, roll)));

  // A spring trickles down a mossy outcrop into the pool.
  oval("#e2bd82", 0, 0.02, 0, 1.56, 0.09, 1.65);
  const water = springWater(1.39, 1.54, 0.71);
  water.position.y = 0.12;
  root.add(water);
  for (const side of [-1, 1]) {
    for (let n = 0; n < 3; n++) {
      const px = side * (0.46 + n * 0.36),
        pz = -1.52 + n * 0.25,
        height = 0.85 - n * 0.25;
      pieces.push(part(rock, "#827a8b", matrixAt(px, 0.1, pz, 0.56, height, 0.48, n), 0.22));
      oval("#83bd56", px, height * 0.92, pz, 0.39, 0.12, 0.35);
    }
    for (let i = 0; i < 4; i++) {
      const px = side * (0.65 + 0.24 * i),
        pz = 1.36 - i * 0.12;
      pieces.push(part(rock, "#a39587", matrixAt(px, 0.08, pz, 0.24, 0.18, 0.23, i), 0.24));
      oval("#619940", px, 0.22, pz, 0.075, 0.25, 0.08, side * 0.35);
      oval(i % 2 ? "#ffd04b" : "#fff7dd", px - side * 0.08, 0.46, pz, 0.104, 0.09, 0.1);
    }
  }
  oval("#57dafa", 0, 0.48, -1.23, 0.36, 0.55, 0.16);
  for (let i = -2; i <= 2; i++) oval("#e6ffff", i * 0.17, 0.23, -1.09, 0.16, 0.12, 0.14);
  // The lily belongs to the static bank. Only the frog and its splash move.
  oval("#31874d", -0.57, 0.145, 0.82, 0.45, 0.036, 0.41);
  oval("#83ce47", -0.57, 0.163, 0.82, 0.43, 0.031, 0.39);
  group();
  oval("#469c39", 0, 0.15, 0, 0.27, 0.18, 0.22);
  oval("#fff3b1", 0, 0.14, 0.1, 0.2, 0.135, 0.15);
  oval("#87d940", 0, 0.29, 0.03, 0.31, 0.17, 0.23);
  for (const side of [-1, 1]) {
    oval("#56af35", side * 0.23, 0.09, -0.07, 0.13, 0.09, 0.17);
    oval("#bada47", side * 0.15, 0.045, 0.18, 0.085, 0.04, 0.11);
    oval("#73c439", side * 0.16, 0.42, 0.075, 0.125, 0.13, 0.12);
    oval("#fff9d6", side * 0.16, 0.43, 0.14, 0.105, 0.11, 0.09);
    oval("#222840", side * 0.16, 0.44, 0.195, 0.069, 0.08, 0.062);
    oval("#ffffff", side * 0.16 - 0.02, 0.475, 0.246, 0.023, 0.023, 0.02);
    oval("#ffac80", side * 0.18, 0.285, 0.212, 0.048, 0.025, 0.024);
  }
  oval("#39482e", 0, 0.27, 0.258, 0.073, 0.012, 0.01);
  const frog = group();
  const react = encounter(2.85, 3.2);
  let diveDelay = Infinity;
  const splash = new T.Mesh(new T.RingGeometry(0.91, 1, 28),
    new T.MeshBasicMaterial({ color: 0xe7ffff, transparent: true, depthWrite: false }));
  splash.rotation.x = -Math.PI / 2;
  splash.position.set(0.33, 0.14, 0.78);
  root.add(splash);
  kit.updaters.push((dt, time, frame) => {
    const distance = frame.heroTier === kit.focus ? Math.hypot(frame.hero.x - x, frame.hero.z - z) : Infinity;
    diveDelay -= dt;
    const pending = diveDelay !== Infinity;
    const age = kit.quality.reduced ? 3.2 : react(dt, pending && diveDelay > 0 ? Infinity : distance, diveDelay <= 0);
    if (diveDelay <= 0) diveDelay = Infinity;
    const { away, height, crouch, ripple } = frogPose(age);
    frog.position.set(-0.57 + 0.9 * away, 0.19 + height, 0.82 - 0.04 * away);
    frog.rotation.y = age < 1.85 ? Math.min(1, age * 5) * 1.48 : -1.48 * Math.min(1, Math.max(0, (2.6 - age) * 4));
    frog.scale.y = 1 - crouch * 0.35 + (kit.quality.reduced ? 0 : 0.04 * Math.sin(time * 3));
    splash.visible = ripple > 0 && ripple < 1;
    splash.scale.setScalar(0.12 + ripple * 0.45);
    splash.material.opacity = 0.92 * (1 - ripple);
  });
  for (let i = -1; i <= 1; i++) {
    pieces.push(part(cylinder, "#907f79", matrixAt(i * 0.72, 0.18, 0, 0.32, 0.15, 0.37, i), 0.15));
    oval("#fff1c8", i * 0.72, 0.33, 0, 0.31, 0.025, 0.36);
  }
  const stones = group();

  // Rolled parchment tied with a red ribbon.
  for (const [color, r, h] of [
    ["#ffebb1", 0.15, 0.42],
    ["#e35946", 0.17, 0.082]
  ] as const)
    pieces.push(part(cylinder, color, matrixAt(0, 0, 0, r, h, r, 0, 0, 1.16)));
  oval("#ffbc35", 0, 0, 0.17, 0.085, 0.085, 0.05);
  const scroll = group();
  scroll.position.set(1.61, 0.6, 0.68);

  const fur = ["#aa90ff", "#79cb59", "#49c9e6"][species];
  const ink = "#312249";
  oval(fur, 0, 0.54, 0, 0.59, 0.55, 0.5);
  oval("#fff3d4", 0, 0.44, 0.31, 0.48, 0.37, 0.22);
  for (const s of [-1, 1]) {
    oval(ink, s * 0.19, 0.53, 0.503, 0.071, 0.098, 0.049);
    oval("#ffffff", s * 0.19 - 0.017, 0.565, 0.548, 0.021, 0.025, 0.015);
    oval("#ff947c", s * 0.31, 0.4, 0.48, 0.074, 0.04, 0.024);
    oval("#593e66", s * 0.27, 0.1, 0.11, 0.14, 0.09, 0.18);
    if (species === 0) {
      oval(fur, s * 0.32, 1, 0, 0.15, 0.38, 0.14, -s * 0.31);
      oval("#ffd2df", s * 0.32, 1.04, 0.1, 0.083, 0.25, 0.06, -s * 0.31);
    } else if (species === 1) {
      oval("#2e8757", s * 0.18, 1.17, 0, 0.13, 0.31, 0.08, -s * 0.95);
      oval("#ffdc61", s * 0.36, 0.81, 0.32, 0.075, 0.06, 0.05);
    } else {
      for (let j = 0; j < 3; j++)
        oval("#ff9664", s * 0.58, 0.47 + j * 0.17, 0, 0.28 - j * 0.035, 0.085, 0.09, s * (j - 1) * 0.45);
    }
  }
  oval(ink, 0, 0.4, 0.53, 0.065, 0.048, 0.02);
  if (open) {
    oval("#ffb023", 0, 0.19, 0.46, 0.29, 0.057, 0.04);
    oval("#16a66e", 0.09, 0.16, 0.5, 0.072, 0.15, 0.05, -0.9);
  }
  const friend = group();
  friend.castShadow = true;
  const hit = hitArea(new T.BoxGeometry(4.5, 1.9, 2.4), { kind: "brook" });
  hit.position.y = 0.93;
  root.add(hit);
  pickables.push(hit);
  const ripple = new T.Mesh(
    new T.RingGeometry(0.92, 1, 28),
    new T.MeshBasicMaterial({ color: 0xffffff, transparent: true, depthWrite: false })
  );
  ripple.rotation.x = -Math.PI / 2;
  ripple.position.set(0, 0.19, -0.67);
  root.add(ripple);
  const mist = new T.Group();
  if (!open) {
    root.add(mist);
    const mat = new T.MeshBasicMaterial({ color: 0xe9f9ff, transparent: true, opacity: 0.39, depthWrite: false });
    for (let n = 0; n < 3; n++) {
      const puff = new T.Mesh(sphere, mat);
      puff.position.set(0.3 * n, 0.35 + n * 0.14, (n - 1) * 0.35);
      puff.scale.set(0.68, 0.32, 0.59);
      mist.add(puff);
    }
  }
  let elapsed = Infinity;
  kit.updaters.push((dt, time) => {
    elapsed += dt;
    water.material.uniforms.time.value = kit.quality.reduced ? 0 : time;
    const t = kit.quality.reduced ? 0 : time * (1.9 + hue);
    const progress = Math.min(1, elapsed / 2.1);
    const hop = Math.abs(Math.sin(progress * Math.PI * 4));
    const breathe = 0.035 * Math.sin(t);
    friend.position.set(
      open ? 3.12 * progress - 1.56 : -1.56,
      (open ? 0.31 * Math.sin(progress * Math.PI) + 0.64 * hop : 0) + 0.06 + Math.max(0, breathe),
      -0.07
    );
    friend.rotation.y = progress < 1 ? 1.32 : Math.sin(t * 0.57) * 0.26 + (open ? -0.42 : 0.29);
    friend.scale.set(size - breathe, size + breathe, size);
    scroll.position.y = 0.65 + 0.09 * Math.sin(t);
    stones.visible = open;
    stones.position.y = -0.42 * Math.max(0, 1 - progress * 5);
    mist.position.x = 0.18 * Math.sin(t);
    const wave = kit.quality.reduced ? 0.5 : (t * 0.4) % 1;
    ripple.scale.setScalar(0.18 + wave * 0.65);
    ripple.material.opacity = 0.85 * (1 - wave);
  });
  return {
    x,
    z,
    y: tier.y,
    greet: (approaching = false) => {
      // Let the camera reach the bank before the first dive. Taps at the bank react immediately.
      diveDelay = approaching ? 1.25 : 0;
      if (open && !kit.quality.reduced && elapsed > 2.1) elapsed = 0;
    }
  };
}
