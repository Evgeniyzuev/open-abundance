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
export const growthFactor = (level) => 1 + 0.2 * (level - 1);
export const floorsAt = (level) => (level < 9 ? 1 : level < 15 ? 2 : 3);
const metre = 0.36;
function residence(stage) {
  return model((box, column) => {
    const roof = stage >= 9 ? 0x285673 : 0xb6482e;
    if (stage === 1) {
      for (const s of [-1, 1]) {
        box(0xe4a341, s * 0.49, 0.67, 0, 1.71, 0.12, 1.55, -s * 0.96);
        for (const z of [-0.79, 0.79])
          box(wood, s * 0.49, 0.67, z, 1.8, 0.085, 0.085, -s * 0.96);
      }
      box(wood, 0, 1.39, 0, 0.13, 0.12, 1.8);
      box(0x794029, 0, 0.24, -0.36, 1.21, 0.48, 0.06);
      return;
    }
    const floors = floorsAt(stage);
    const h = 0.98;
    function block(x, z, w, d, n) {
      for (let f = 0; f < n; f++) {
        const y = f * h;
        box(stage === 4 ? 0xf0af6e : cream, x, y + h / 2, z, w, h, d);
        box(
          stage === 15 ? gold : wood,
          x,
          y + 0.055,
          z,
          w + 0.09,
          0.11,
          d + 0.09,
        );
        for (const s of [-1, 1]) {
          const front = z + (s * d) / 2;
          for (const a of [-1, 1]) {
            const wx = x + a * w * 0.31;
            box(slate, wx, y + 0.52, front, 0.31, 0.49, 0.07);
            box(0xffbf55, wx, y + 0.52, front, 0.24, 0.41, 0.09);
            box(cream, wx, y + 0.52, front, 0.03, 0.45, 0.11);
            box(wood, wx, y + 0.26, front, 0.39, 0.06, 0.17);
            box(
              slate,
              x + (s * w) / 2,
              y + 0.52,
              z + a * d * 0.25,
              0.055,
              0.47,
              0.29,
            );
            box(
              gold,
              x + (s * w) / 2,
              y + 0.52,
              z + a * d * 0.25,
              0.07,
              0.39,
              0.23,
            );
          }
          box(wood, x, y + 0.36, front, 0.35, 0.72, 0.08);
          box(0x388287, x, y + 0.33, front, 0.27, 0.65, 0.1);
        }
      }
      const y = h * n;
      for (let j = 0; j < 7; j++) {
        const k = 1 - j * 0.115;
        box(
          j === 0 ? wood : roof,
          x,
          y + 0.045 + j * 0.08,
          z,
          (w + 0.27) * k,
          0.095,
          (d + 0.27) * k,
        );
      }
      box(gold, x, y + 0.61, z, w * 0.28, 0.08, d * 0.28);
    }
    block(0, 0, 2, 1.5, floors);
    if (stage >= 9) {
      for (const s of [-1, 1]) {
        block(1.38 * s, -0.12, 0.97, 1.26, floors - 1);
        column(cream, s * 0.49, 0.51, 1.09, 0.065, 1);
        column(gold, s * 0.49, 0.1, 1.09, 0.105, 0.17);
      }
      box(cream, 0, 0.99, 1, 1.36, 0.1, 0.76);
      box(gold, 0, 1.25, 1.33, 1.32, 0.05, 0.05);
      for (let i = -5; i <= 5; i++)
        column(cream, i * 0.12, 1.13, 1.33, 0.017, 0.24);
    }
    for (let j = 0; j < 3; j++)
      box(
        cream,
        0,
        0.12 - j * 0.04,
        0.84 + j * 0.14,
        0.83 + j * 0.11,
        0.12,
        0.17,
      );
  });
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

  const home = islands[0].group;
  const houses = [1, 4, 9, 15].map((stage) =>
    add(home, residence(stage), 0, 0.15),
  );
  const tower = add(
    home,
    model((box, column) => {
      column(0x258988, 0, 0.5, 0, 0.155, 1, 0.33);
      for (let j = 0; j < 6; j++) {
        const a = (j * Math.PI) / 3;
        column(
          gold,
          0.17 * Math.cos(a),
          0.5,
          0.17 * Math.sin(a),
          0.023,
          1,
          0.05,
        );
      }
    }),
    0,
    0.15,
    0,
  );
  const crown = add(
    home,
    model((box, column) => {
      column(slate, 0, 0, 0, 0.46, 0.17, 0.22);
      column(gold, 0, 0.1, 0, 0.47, 0.07);
    }),
  );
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
    lights.scale.setScalar(i ? island.size : 4.8);
    if (!i) lights.position.y = 0.15;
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
    const start = islands[0].size * 0.98,
      end = island.r - island.size * 0.86;
    const y = (f) => T.MathUtils.lerp(0.68, island.elevation + 0.055, f);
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
    const stage = level < 3.99 ? 0 : level < 8.99 ? 1 : level < 14.99 ? 2 : 3;
    const factor = growthFactor(level);
    const width = 1 + 0.046 * (level - 1);
    tower.scale.set(width, 0.69 + metre * (level - 1), width);
    crown.scale.setScalar(width);
    crown.position.y = tower.position.y + tower.scale.y;
    houses.forEach((house, index) => {
      house.visible = index === stage;
      house.scale.set(0.78 * factor, 0.96 + 0.03 * (level - 1), 0.78 * factor);
      house.position.set(
        stage === 0 ? -1.85 : 0,
        0.15,
        stage === 0 ? -0.75 : 0,
      );
    });
    warm.emissive.setRGB(0.43 * night, 0.24 * night, 0.03 * night);
    for (const { path, bank, index } of links) {
      path.visible = level >= 2.95 && done >= 2 + index * 3;
      const f = T.MathUtils.clamp((done - 10 - index * 3) / 5, 0, 1);
      bank.visible = path.visible && f > 0;
      bank.scale.set(f, 0.35 + 0.65 * f, 1);
    }
    for (const { island, i, lights, kiosk } of settlements) {
      const close =
        island.group.visible &&
        island.body.visible &&
        island.size / dist > 0.019;
      if (!i) lights.position.z = Math.max(0, 1.15 * factor - 3.2);
      lights.visible = close && done >= 1 + (i % 6);
      kiosk.visible = close && i > 0 && done >= 7 + (i % 13);
    }
    return home.position.y + crown.position.y + 0.135 * width;
  };
}
