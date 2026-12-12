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
  const box = (x, y, z, c, w, h, d, angle = 0) =>
    add(new T.BoxGeometry(), x, y, z, c, w, h, d, 0, 0, angle);
  const cyl = (x, y, z, c, r, h, b = r, n = 12) =>
    add(new T.CylinderGeometry(r, b, h, n), x, y, z, c);
  const roof = 0xd66238,
    cream = 0xffe6aa,
    wood = 0x875035,
    teal = 0x277567,
    dark = 0x29495b;
  const snow = kind === "peaks" || kind === "stars";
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
  function house(x, z, s) {
    shadow(x + 0.04, z + 0.01, 0.43 * s);
    box(x, 0.24 * s, z, cream, 0.7 * s, 0.48 * s, 0.56 * s);
    for (const sign of [-1, 1]) {
      box(
        x + sign * 0.2 * s,
        0.59 * s,
        z,
        roof,
        0.52 * s,
        0.09 * s,
        0.72 * s,
        -sign * 0.57,
      );
      box(
        x + sign * 0.21 * s,
        0.26 * s,
        z + 0.29 * s,
        dark,
        0.14 * s,
        0.18 * s,
        0.02 * s,
      );
      box(
        x + sign * 0.21 * s,
        0.26 * s,
        z + 0.31 * s,
        0xffbe41,
        0.1 * s,
        0.13 * s,
        0.02 * s,
      );
    }
    box(x, 0.28 * s, z, cream, 0.39 * s, 0.39 * s, 0.55 * s, 0.785);
    box(x, 0.15 * s, z + 0.3 * s, wood, 0.14 * s, 0.3 * s, 0.03 * s);
    box(
      x + 0.23 * s,
      0.67 * s,
      z - 0.13 * s,
      wood,
      0.09 * s,
      0.36 * s,
      0.12 * s,
    );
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
    house(-0.29, -0.23, 1.05);
    tree(0.48, -0.47, 0.96);
    tree(-0.75, 0.15, 0.65, true);
    for (let i = 0; i < 5; i++)
      rock(
        -0.26 + i * 0.065,
        0.028,
        0.16 + i * 0.16,
        0xeace9b,
        0.099,
        0.026,
        0.072,
      );
    {
      for (let i = 0; i < 7; i++)
        box(
          -0.59 + i * 0.1,
          0.38,
          0.2,
          i % 2 ? cream : kind === "cafe" ? teal : roof,
          0.1,
          0.06,
          0.32,
        );
      for (let i = 0; i < 3; i++)
        cyl(0.36 + i * 0.1, 0.105, 0.38 - i * 0.21, roof, 0.07, 0.2, 0.11);
    }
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
    tree(-0.62, 0.16, 1, true);
    tree(0.54, -0.38, 1.1, true);
    for (let j = 0; j < 3; j++) {
      cyl(
        0,
        0.2 + j * 0.32,
        0,
        0xcb4032,
        0.33 - j * 0.04,
        0.35,
        0.33 - j * 0.04,
        6,
      );
      cyl(0, 0.43 + j * 0.32, 0, dark, 0.14, 0.23, 0.54 - j * 0.06, 6);
    }
    cyl(0, 1.2, 0, 0xeaa339, 0.01, 0.34, 0.06);
  } else if (kind === "stars") {
    cyl(0, 0.33, 0, cream, 0.45, 0.65);
    add(new T.SphereGeometry(0.46, 16, 10), 0, 0.64, 0, 0x4387af);
    box(0, 0.96, 0, dark, 0.12, 0.34, 0.55);
    box(0.24, 1.05, 0, dark, 0.17, 0.69, 0.17, -0.75);
  } else if (kind === "peaks") {
    for (let j = 0; j < 3; j++) {
      let h = [1, 1.58, 0.81][j];
      cyl((j - 1) * 0.44, h / 2, 0, 0x75849b, 0, h, 0.58, 7);
      cyl((j - 1) * 0.44, h * 0.84, 0, 0xfffaff, 0, h * 0.34, 0.206, 7);
    }
  } else {
    for (let i = 0; i < 6; i++)
      tree(
        0.58 * Math.sin(i * 1.1),
        0.58 * Math.cos(i * 1.1),
        0.6 + rnd() * 0.65,
        kind === "garden",
      );
  }
  for (let i = 0; i < 42 && !snow && !beach && !distant; i++) {
    let a = rnd() * tau,
      r = 0.68 + rnd() * 0.28;
    rock(
      Math.sin(a) * r,
      0.06,
      Math.cos(a) * r,
      [0xff805c, 0xffde52, 0xfff6df, 0x5ba634][i % 4],
      0.022 + rnd() * 0.027,
      0.06,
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
