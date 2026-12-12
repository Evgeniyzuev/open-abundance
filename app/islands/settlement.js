import * as T from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

// Bake each construction stage into a single draw call.
function model(build) {
  const parts = [];
  function part(geometry, color, x, y, z, rotation = 0) {
    geometry.rotateZ(rotation).translate(x, y, z);
    const c = new T.Color(color),
      colors = [];
    for (let i = 0; i < geometry.attributes.position.count; i++)
      colors.push(c.r, c.g, c.b);
    geometry.setAttribute("color", new T.Float32BufferAttribute(colors, 3));
    parts.push(geometry);
  }
  const box = (c, x, y, z, w, h, d, a) =>
    part(new T.BoxGeometry(w, h, d), c, x, y, z, a);
  const column = (c, x, y, z, r, h, b = r) =>
    part(new T.CylinderGeometry(r, b, h, 12), c, x, y, z);
  build(box, column);
  const g = mergeGeometries(parts);
  parts.forEach((p) => p.dispose());
  return g;
}
const wood = 0x9c5d3b,
  gold = 0xfeb94d,
  cream = 0xffe6b9,
  slate = 0x304866;
function lamp(box, column, x, y, z, s) {
  column(slate, x, y + 0.18 * s, z, 0.025 * s, 0.36 * s);
  column(gold, x, y + 0.4 * s, z, 0.074 * s, 0.13 * s);
  column(slate, x, y + 0.51 * s, z, 0, 0.1 * s, 0.12 * s);
}
function cottage(box, column) {
  box(cream, 0, 0.16, 0, 0.49, 0.32, 0.38);
  for (const sign of [-1, 1]) {
    box(0xc55037, sign * 0.138, 0.39, 0, 0.35, 0.055, 0.5, -sign * 0.57);
    box(slate, sign * 0.14, 0.19, 0.198, 0.095, 0.105, 0.02);
    box(gold, sign * 0.14, 0.19, 0.212, 0.074, 0.08, 0.012);
  }
  box(wood, 0, 0.1, 0.2, 0.08, 0.2, 0.02);
  column(wood, 0.13, 0.47, -0.09, 0.042, 0.2);
}
export function settlement(scene, islands) {
  const standard = new T.MeshLambertMaterial({ vertexColors: true });
  const warm = standard.clone();
  const add = (parent, g, x = 0, y = 0, z = 0, m = standard) => {
    const mesh = new T.Mesh(g, m);
    mesh.position.set(x, y, z);
    parent.add(mesh);
    return mesh;
  };
  const tower = add(
    scene,
    model((box, column) => {
      column(cream, 0, 0.5, 0, 0.23, 1, 0.41);
      for (let i = 0; i < 4; i++)
        column(
          i % 2 ? gold : slate,
          0,
          0.17 + i * 0.26,
          0,
          0.405 - i * 0.046,
          0.054,
        );
      column(slate, 0, 0.98, 0, 0.5, 0.1);
      column(gold, 0, 1.05, 0, 0.46, 0.05);
      for (let j = 0; j < 8; j++) {
        const a = (j * Math.PI) / 4;
        column(gold, 0.42 * Math.sin(a), 1.14, 0.42 * Math.cos(a), 0.019, 0.2);
      }
    }),
    0.66,
    0.86,
    0.5,
  );
  const wing = model(cottage);
  const home = islands[0].group;
  const extensions = [
    add(home, wing, -1.47, 0.05, -0.51),
    add(home, wing, -0.62, 1.02, -0.5),
  ];
  extensions[0].scale.setScalar(1.7);
  extensions[1].scale.setScalar(1.85);
  const lamps = model((box, column) => {
    lamp(box, column, -0.35, 0.04, 0.74, 0.72);
    lamp(box, column, 0.32, 0.04, 0.78, 0.72);
  });
  const outpost = model((box, column) => {
    box(wood, 0, 0.04, 0, 0.44, 0.08, 0.32);
    for (const s of [-1, 1]) column(wood, s * 0.17, 0.18, 0, 0.021, 0.34);
    for (let j = 0; j < 5; j++)
      box(
        j % 2 ? cream : 0x169495,
        (j - 2) * 0.097,
        0.36,
        0,
        0.098,
        0.045,
        0.36,
      );
  });
  const settlements = islands.map((island, i) => {
    const lights = add(island.group, lamps, 0, 0, 0, warm);
    lights.scale.setScalar(island.size);
    const kiosk = add(
      island.group,
      outpost,
      -0.65 * island.size,
      0.035 * island.size,
      0.35 * island.size,
    );
    kiosk.scale.setScalar(island.size * 0.75);
    return { island, i, lights, kiosk };
  });
  const links = islands.slice(1, 7).map((island, index) => {
    const axis = new T.Group();
    scene.add(axis);
    axis.rotation.y = Math.atan2(
      island.group.position.x,
      island.group.position.z,
    );
    const start = 2.06,
      end = island.r - island.size * 0.86;
    const y = (f) => T.MathUtils.lerp(0.51, island.elevation + 0.055, f);
    const path = add(
      axis,
      model((box, column) => {
        const n = 12;
        for (let j = 0; j <= n; j++) {
          const f = j / n,
            z = T.MathUtils.lerp(start, end, f);
          box(
            j % 2 ? 0xc17a40 : 0xedb568,
            0,
            y(f),
            z,
            0.54,
            0.07,
            ((end - start) / n) * 0.95,
          );
          if (j % 4 === 0)
            for (const side of [-1, 1]) {
              column(wood, 0.24 * side, y(f) + 0.08, z, 0.032, 0.29);
              column(gold, 0.24 * side, y(f) + 0.24, z, 0.038, 0.045);
            }
        }
      }),
    );
    const bank = add(
      axis,
      model((box, column) => {
        for (let j = 0; j < 7; j++) {
          const f = j / 6,
            z = T.MathUtils.lerp(start, end, f),
            h = y(f) - 0.07,
            r = 0.64 + 0.09 * Math.sin(j + index);
          column(0x876b56, 0, h * 0.5 - 0.05, z, r, h, r * 0.82);
          column(j % 2 ? 0x9ac748 : 0x81b83a, 0, h - 0.05, z, r + 0.045, 0.1);
          column(0x43894f, j % 2 ? 0.42 : -0.42, h + 0.1, z, 0.02, 0.36, 0.15);
        }
      }),
    );
    return { path, bank, index };
  });
  return (level, done, night, dist) => {
    tower.scale.y = 0.12 + level * 0.135;
    warm.emissive.setRGB(0.43 * night, 0.24 * night, 0.03 * night);
    extensions.forEach((m, i) => {
      m.visible = done >= (i ? 21 : 8);
    });
    for (const { path, bank, index } of links) {
      path.visible = done >= 2 + index * 3;
      const f = T.MathUtils.clamp((done - 10 - index * 3) / 5, 0, 1);
      bank.visible = f > 0;
      bank.scale.set(f, 0.35 + 0.65 * f, 1);
    }
    for (const { island, i, lights, kiosk } of settlements) {
      const close =
        island.group.visible &&
        island.body.visible &&
        island.size / dist > 0.019;
      lights.visible = close && done >= 1 + (i % 6);
      kiosk.visible = close && i > 0 && done >= 7 + (i % 13);
    }
    return tower.position.y + tower.scale.y * 1.1;
  };
}
