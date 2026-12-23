import { pineGeometry } from "../../lib/world/vegetation.ts";
import * as T from "three";

// Static miniatures share one vertex-coloured mesh per island.
export function miniature(kind, seed, distant = false) {
  let pos = [],
    rgb = [],
    norm = [];
  const rnd = () =>
    (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  const tau = Math.PI * 2;
  function add(g, x, y, z, c, w = 1, h = 1, d = 1, rx = 0, ry = 0, rz = 0) {
    if (g.index) g = g.toNonIndexed();
    g.scale(w, h, d).rotateX(rx).rotateZ(rz).rotateY(ry).translate(x, y, z);
    g.computeVertexNormals();
    const color = new T.Color(c);
    pos.push(...g.attributes.position.array);
    norm.push(...g.attributes.normal.array);
    for (let i = 0; i < g.attributes.position.count; i++)
      rgb.push(color.r, color.g, color.b);
    g.dispose();
  }
  const rock = (x, y, z, c, r, h = r, d = r) =>
    add(
      distant ? new T.OctahedronGeometry(1) : new T.DodecahedronGeometry(1),
      x,
      y,
      z,
      c,
      r,
      h,
      d,
      0,
      rnd() * tau,
    );
  const cyl = (x, y, z, c, r, h, b = r, n = 12) =>
    add(new T.CylinderGeometry(r, b, h, n), x, y, z, c);
  const wood = 0x875035;
  const snow = kind === "stars";
  const beach = kind === "beach";
  cyl(0, -0.55, 0, 0x80625b, 1, 0.95, 0.45);
  cyl(0, -1.03, 0, 0x57495d, 0.5, 0.5, 0.12);
  for (let i = 0; i < 21 && !distant; i++) {
    const a = (tau * i) / 21,
      r = 0.79,
      depth = 0.35 + rnd() * 0.52;
    rock(
      Math.cos(a) * r,
      -depth,
      Math.sin(a) * r,
      [0x806561, 0xa37e69, 0x635566, 0xb09272][i % 4],
      0.29,
      depth,
      0.31,
    );
  }
  cyl(
    0,
    -0.075,
    0,
    snow ? 0xd4eafa : beach ? 0xffd989 : 0x91bd47,
    1.04,
    0.17,
    1,
    24,
  );
  // A mottled meadow and shadows under larger props, baked into the static mesh.
  for (let i = 0; i < 70 && !snow && !beach && !distant; i++) {
    const a = tau * rnd(),
      r = 0.93 * Math.sqrt(rnd());
    cyl(
      r * Math.sin(a),
      0.011 + rnd() * 0.002,
      r * Math.cos(a),
      [0x91bd47, 0x9aca4b, 0x87b93b, 0xafd451][i % 4],
      0.045 + rnd() * 0.093,
      0.002,
      undefined,
      7,
    );
  }
  const shadow = (x, z, r) => cyl(x, 0.016, z, 0x729f3e, r, 0.003);

  for (let i = 0; i < 32 && !distant; i++) {
    const a = (tau * i) / 32,
      x = 0.965 * Math.cos(a),
      z = 0.965 * Math.sin(a);
    rock(
      x,
      -0.06,
      z,
      snow
        ? 0xf3fbff
        : beach
          ? 0xffdf9d
          : [0x91bf46, 0x70a535, 0xb9d950][i % 3],
      0.15,
      0.095,
      0.15,
    );
    if (!beach && i % 3 === 0)
      for (let j = 0; j < 4; j++)
        rock(x, -0.11 - j * 0.084, z, 0x439552, 0.08 - j * 0.013, 0.075);
  }
  function tree(x, z, s, pink = false) {
    shadow(x + 0.04, z + 0.04, 0.2 * s);
    cyl(x, 0.21 * s, z, wood, 0.04 * s, 0.42 * s);
    for (let i = 0; i < 4; i++)
      rock(
        x + Math.sin(i * 2) * 0.1 * s,
        (0.45 + i * 0.07) * s,
        z + Math.cos(i * 2) * 0.1 * s,
        pink
          ? [0xff83ac, 0xffbbca][i % 2]
          : [0x207452, 0x328c47, 0x6bb538, 0x99cc40][i],
        0.22 * s,
        0.24 * s,
      );
  }
  function pine(x, z, h, frost = false) {
    // Bake the shared asset into the island, keeping one draw call.
    const tree = pineGeometry(distant, frost);
    tree.scale(h, h, h).translate(x, 0, z);
    pos.push(...tree.attributes.position.array);
    norm.push(...tree.attributes.normal.array);
    rgb.push(...tree.attributes.color.array);
    tree.dispose();
  }
  if (kind === "home") {
    for (let i = 0; i < 32; i++) {
      const a = i * 2.4,
        r = 0.73 + 0.19 * rnd();
      if (Math.cos(a) > 0.75 || (distant && i % 3)) continue;
      tree(Math.sin(a) * r, Math.cos(a) * r, 0.12 + 0.21 * rnd(), i % 3 === 0);
    }
    for (let j = 0; j < 12; j++)
      rock(
        0.024 * Math.sin(j),
        0.015,
        0.12 + j * 0.074,
        0xeace9b,
        0.052,
        0.009,
        0.038,
      );
  } else if (kind === "studio" || kind === "cafe") {
    // A natural clearing leaves room for the market earned here.
    for (let j = 0; j < 5; j++) {
      const x = -0.61 + j * 0.3,
        z = -0.64 + 0.47 * x * x;
      if (kind === "studio") pine(x, z, 0.58 + 0.53 * rnd());
      else tree(x, z, 0.54 + 0.38 * rnd(), j === 2);
    }
    if (kind === "cafe") rock(0.39, 0.022, 0.03, 0x4abdbc, 0.4, 0.022, 0.23);
  } else if (kind === "beach") {
    cyl(0, 0.02, 0, 0x38d6ce, 0.64, 0.04, 0.65, 22);
    for (const x of [-0.57, 0.54]) {
      cyl(x, 0.42, 0, wood, 0.034, 0.84, 0.07);
      for (let i = 0; i < 8; i++)
        add(
          new T.OctahedronGeometry(),
          x,
          0.81,
          0,
          i % 2 ? 0x449d49 : 0x9aca3c,
          0.12,
          0.07,
          0.55,
          0.3,
          i * 0.8,
        );
    }
  } else if (kind === "japan") {
    tree(-0.58, -0.38, 0.8, true);
    tree(0.52, -0.4, 1.1, true);
    tree(0.74, 0.03, 0.62, true);
    for (let j = 0; j < 6; j++)
      rock(
        0.24 + 0.065 * Math.sin(j),
        0.02,
        j * 0.17 - 0.55,
        0x69cbe3,
        0.15,
        0.02,
        0.15,
      );
  } else if (kind === "stars") {
    rock(0.16, 0.015, 0.07, 0x86d4f4, 0.49, 0.024, 0.31);
    pine(-0.54, -0.42, 0.84, true);
    pine(0.02, -0.58, 1.06, true);
    pine(0.57, -0.35, 0.67, true);
    for (let j = 0; j < 4; j++)
      rock(0.52 + j * 0.095, 0.05, 0.22 - j * 0.12, 0x8cabc5, 0.13);
  } else if (kind === "hills") {
    // Low rolling green hills with a lookout flag: nothing tall, so the view across the island stays open.
    const dome = (x, z, r, h, c) =>
      add(new T.SphereGeometry(1, 16, 9), x, 0, z, c, r, h, r);
    const tilt = rnd() * 0.5 - 0.25;
    dome(-0.38 + tilt, -0.2, 0.44, 0.26, 0x83b543);
    dome(0.32, 0.08 + tilt * 0.4, 0.52, 0.34, 0x97c64a);
    dome(-0.06, 0.55, 0.3, 0.17, 0x76a93a);
    // A lookout on the highest hill.
    cyl(0.32, 0.46, 0.08 + tilt * 0.4, wood, 0.016, 0.28);
    add(new T.BoxGeometry(1, 1, 1), 0.38, 0.58, 0.08 + tilt * 0.4, 0xff7a59, 0.13, 0.08, 0.012);
    for (const [x, z, s] of [[-0.62, 0.22, 0.45], [0.7, -0.38, 0.5], [-0.3, -0.55, 0.38]])
      tree(x, z, s, false);
    for (let j = 0; j < 14 && !distant; j++) {
      const a = tau * rnd(), r = 0.2 + 0.7 * Math.sqrt(rnd());
      rock(Math.sin(a) * r, 0.03, Math.cos(a) * r, [0xff9fc0, 0xffe27a, 0xffffff][j % 3], 0.035, 0.03);
    }
  } else if (kind === "harbor") {
    // A small harbour: a wooden pier into the sea and a slim lighthouse on a rock.
    for (let j = 0; j < 7; j++)
      add(new T.BoxGeometry(1, 1, 1), 0.75 + j * 0.13, 0.04, 0, j % 2 ? 0xa86f44 : 0x935d38, 0.12, 0.03, 0.2);
    for (const x of [0.78, 1.1, 1.4]) for (const z of [-0.12, 0.12]) cyl(x, -0.02, z, wood, 0.022, 0.2);
    rock(-0.4, 0.04, -0.28, 0x8b8e9a, 0.3, 0.16, 0.26);
    for (let j = 0; j < 4; j++)
      cyl(-0.4, 0.26 + j * 0.15, -0.28, j % 2 ? 0xf3f0ea : 0xd94f43, 0.075 - j * 0.006, 0.15, 0.085 - j * 0.006, 10);
    cyl(-0.4, 0.9, -0.28, 0x3a3f58, 0.1, 0.06, 0.09, 10);
    add(new T.ConeGeometry(0.11, 0.14, 10), -0.4, 0.99, -0.28, 0xd94f43);
    cyl(-0.4, 0.905, -0.28, 0xffe9a0, 0.055, 0.05, 0.055, 8);
    tree(0.1, 0.55, 0.55, false);
    tree(-0.7, 0.3, 0.4, false);
  } else if (kind === "lake") {
    // A round lake with reeds and a lone tree: flat, bright and open.
    cyl(0.05, 0.02, 0.0, 0x4abdbc, 0.62, 0.035, 0.63, 24);
    cyl(0.05, 0.04, 0.0, 0x7be0e8, 0.45, 0.012, 0.46, 24);
    for (let j = 0; j < 9; j++) {
      const a = 0.4 + j * 0.55, r = 0.62 + 0.04 * rnd();
      cyl(0.05 + Math.cos(a) * r, 0.1, Math.sin(a) * r, 0x5b8f3a, 0.011, 0.2);
      if (j % 3 === 0) cyl(0.05 + Math.cos(a) * r, 0.22, Math.sin(a) * r, 0x8a5a3a, 0.022, 0.06);
    }
    tree(-0.68, -0.3, 0.7, false);
    tree(0.62, 0.62, 0.45, true);
    rock(0.74, 0.04, -0.32, 0x9aa0ad, 0.12, 0.08, 0.1);
  } else {
    for (let i = 0; i < 6; i++)
      tree(
        0.58 * Math.sin(i * 1.1),
        0.58 * Math.cos(i * 1.1),
        0.6 + rnd() * 0.65,
        kind === "garden",
      );
  }
  const g = new T.BufferGeometry();
  for (const [name, data] of Object.entries({
    position: pos,
    color: rgb,
    normal: norm,
  }))
    g.setAttribute(name, new T.Float32BufferAttribute(data, 3));
  return g;
}
