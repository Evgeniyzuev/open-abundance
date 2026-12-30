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
export const stages = [
  [1, "Шалаш", "Hut"],
  [2, "Палатка", "Tent"],
  [3, "Бытовка", "Cabin"],
  [4, "Избушка", "Log cabin"],
  [5, "Хижина", "Lodge"],
  [6, "Коттедж", "Cottage"],
  [7, "Веранда", "Veranda"],
  [8, "Мастерская", "Workshop"],
  [9, "Второй этаж", "Second floor"],
  [11, "Зимний сад", "Winter garden"],
  [13, "Башенка", "Turret"],
  [15, "Особняк", "Mansion"],
  [18, "Бельведер", "Belvedere"],
  [20, "Усадьба", "Estate"],
];
export const stageAt = (level) => stages.findLastIndex(([n]) => level >= n);
function shelter(stage, box, column) {
  if (stage === 2) {
    column(0x158982, 0, 0.33, 0, 0.85, 0.66, 1);
    column(0xff9b36, 0, 1.08, 0, 0.06, 0.86, 0.96);
    box(slate, 0, 0.36, 0.91, 0.53, 0.73, 0.11);
    for (const s of [-1, 1])
      box(cream, s * 0.32, 0.36, 0.97, 0.15, 0.78, 0.08, s * 0.22);
    column(wood, 0, 1.56, 0, 0.027, 0.39);
    box(0xe83e52, 0.16, 1.7, 0, 0.32, 0.16, 0.03);
  } else if (stage === 3) {
    box(0x408393, 0, 0.49, 0, 2.25, 0.98, 1.22);
    for (let i = -10; i <= 10; i++)
      box(0x73acb0, i * 0.104, 0.49, 0, 0.033, 0.95, 1.25);
    box(cream, 0, 1, 0, 2.37, 0.11, 1.36);
    box(slate, 0, 0.06, 0, 2.34, 0.12, 1.35);
    box(0xe69339, -0.61, 0.46, 0.64, 0.48, 0.86, 0.06);
    for (const x of [0.13, 0.65]) {
      box(slate, x, 0.57, 0.65, 0.48, 0.46, 0.08);
      box(0xffdc86, x, 0.57, 0.7, 0.39, 0.39, 0.03);
    }
    box(wood, -0.6, 0.06, 0.84, 0.73, 0.12, 0.43);
    box(slate, 0.66, 1.16, -0.25, 0.55, 0.24, 0.31);
  } else if (stage === 4) {
    for (let j = 0; j < 8; j++)
      box(j % 2 ? wood : 0xb57443, 0, 0.068 + j * 0.13, 0, 1.88, 0.124, 1.45);
    for (const s of [-1, 1]) {
      box(0xb23824, s * 0.51, 1.38, 0, 1.34, 0.13, 1.85, -s * 0.64);
      box(cream, s * 0.61, 0.58, 0.75, 0.4, 0.46, 0.08);
      box(gold, s * 0.61, 0.58, 0.8, 0.32, 0.37, 0.04);
    }
    for (let j = 0; j < 6; j++)
      box(wood, 0, 1.07 + j * 0.11, 0, 1.8 - j * 0.27, 0.12, 1.44);
    box(0x5b3931, 0, 0.39, 0.76, 0.44, 0.78, 0.08);
    box(slate, 0.58, 1.54, -0.38, 0.22, 0.85, 0.25);
  } else {
    column(0xd88648, 0, 0.47, 0, 0.92, 0.94);
    for (let j = 0; j < 6; j++)
      column(
        j % 2 ? 0xe7a336 : 0xf8c457,
        0,
        1 + j * 0.14,
        0,
        1.06 - j * 0.18,
        0.18,
        1.31 - j * 0.18,
      );
    for (let i = 0; i < 10; i++)
      column(
        wood,
        0.96 * Math.sin(0.628 * i),
        0.49,
        0.96 * Math.cos(0.628 * i),
        0.04,
        0.98,
      );
    box(0x674331, 0, 0.39, 0.94, 0.46, 0.78, 0.08);
    for (const s of [-1, 1]) box(gold, s * 0.55, 0.57, 0.75, 0.23, 0.32, 0.12);
  }
}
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
    if (stage <= 5) return shelter(stage, box, column);
    const floors = floorsAt(stage);
    const h = 0.98;
    function block(x, z, w, d, n) {
      for (let f = 0; f < n; f++) {
        const y = f * h;
        box(stage === 6 ? 0xf0af6e : cream, x, y + h / 2, z, w, h, d);
        box(
          stage >= 15 ? gold : wood,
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
    if (stage === 7 || stage === 8) {
      box(wood, 0, 0.08, 1.09, 2.35, 0.15, 0.85);
      box(0x418579, 0, 0.96, 1.07, 2.4, 0.11, 0.84);
      for (const s of [-1, 1]) column(cream, s * 0.99, 0.5, 1.4, 0.052, 0.96);
    }
    if (stage === 8) block(-1.39, -0.19, 1, 1.52, 1);
    if (stage >= 11) {
      box(0x70c9cc, 1.42, 0.51, 0.85, 0.92, 0.94, 0.88);
      for (let j = 0; j < 5; j++)
        box(cream, 0.96 + j * 0.23, 0.52, 0.86, 0.035, 1, 0.94);
      box(0x267d80, 1.42, 1.04, 0.85, 1.06, 0.1, 1);
    }
    if (stage >= 13) {
      const h = floors + 0.44;
      column(cream, -1.44, h / 2, 0.45, 0.48, h);
      column(gold, -1.44, h, 0.45, 0.52, 0.12);
      column(roof, -1.44, h + 0.44, 0.45, 0.03, 0.87, 0.61);
      for (let j = 0; j < floors; j++)
        box(slate, -1.44, j + 0.63, 0.93, 0.19, 0.41, 0.035);
    }
    if (stage >= 18) {
      for (const s of [-1, 1])
        column(cream, 1.43 + s * 0.32, 2.74, -0.1, 0.05, 1.25);
      column(roof, 1.43, 3.54, -0.1, 0.1, 0.59, 0.65);
      column(gold, 1.43, 3.87, -0.1, 0.07, 0.17);
    }
    if (stage === 20) {
      for (const s of [-1, 1]) {
        box(cream, s * 1.29, 0.12, 1.52, 1.01, 0.22, 0.66);
        for (let j = 0; j < 3; j++)
          column(0x238657, s * (0.94 + j * 0.32), 0.43, 1.64, 0.06, 0.54, 0.19);
      }
    }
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
export const districts = [
  ["Поселение", "Settlement"],
  ["Площадь", "Square"],
  ["Пристань", "Pier"],
  ["Парусная гавань", "Sailing harbor"],
  ["Сады", "Gardens"],
  ["Город", "Town"],
  ["Воздушный порт", "Airport"],
  ["Обсерватория", "Observatory"],
  ["Небоскрёбы", "Skyscrapers"],
  ["Город будущего", "City of the future"],
];

function buildCity(home, add) {
  const parts = [];
  const place = (level, x, z, draw) => {
    const mesh = add(home, model(draw), x, 0.16, z);
    parts.push({ level, mesh });
    return mesh;
  };
  const block = (level, x, z, n, roof) => {
    place(level, x, z, (box, column) => {
      box(cream, 0, n * 0.48, 0, 1.58, n * 0.96, 1.42);
      for (let i = 0; i < n; i++) {
        box(slate, 0, 0.1 + i * 0.96, 0, 1.69, 0.13, 1.53);
        for (const side of [-1, 1])
          for (const u of [-0.42, 0.42]) {
            box(gold, u, 0.56 + i * 0.96, side * 0.72, 0.32, 0.45, 0.05);
            box(gold, side * 0.8, 0.56 + i * 0.96, u, 0.05, 0.45, 0.27);
          }
      }
      column(roof, 0, n * 0.96 + 0.43, 0, 0.15, 0.93, 1.32);
      column(gold, 0, n * 0.96 + 0.95, 0, 0.09, 0.24);
    });
  };
  block(21, -7.4, 5.25, 1, 0xc34c34);
  block(21, 7.45, 4.23, 1, 0x138585);
  place(22, 0, 8.35, (box, column) => {
    column(0xf0cd91, 0, 0.1, 0, 2.1, 0.19);
    column(cream, 0, 0.31, 0, 1.08, 0.32);
    column(0x49cdea, 0, 0.49, 0, 0.94, 0.06);
    column(0x99eaff, 0, 0.95, 0, 0.07, 0.95, 0.27);
    for (const s of [-1, 1]) lamp(box, column, s * 1.68, 0.17, 0, 2);
  });
  place(23, -5.8, 10.65, (box, column) => {
    for (let j = 0; j < 12; j++)
      box(j % 2 ? wood : 0xc78853, 0, 0.13, j * 0.25, 1.38, 0.16, 0.235);
    for (const s of [-1, 1])
      for (let j = 0; j < 4; j++)
        column(slate, s * 0.65, -0.13, j * 0.86, 0.085, 1.32);
  });
  const yacht = place(24, -7.65, 12.35, (box, column) => {
    column(wood, 0, 0.05, 0, 0.95, 0.48, 0.58);
    column(cream, 0, 0.33, 0, 0.98, 0.12);
    column(slate, 0, 1.55, 0, 0.04, 2.6);
    for (let j = 0; j < 13; j++)
      box(
        j % 4 ? cream : 0x21b3bc,
        0.46 - j * 0.034,
        0.66 + j * 0.15,
        0,
        0.95 - j * 0.069,
        0.16,
        0.066,
      );
    box(0xe85437, 0.23, 2.77, 0, 0.48, 0.2, 0.08);
  });
  yacht.scale.z = 0.52;
  for (const s of [-1, 1]) {
    place(25, s * 5.36, 8.28, (box, column) => {
      for (let j = 0; j < 4; j++) {
        const x = (j - 1.5) * 0.62;
        column(wood, x, 0.41, 0, 0.078, 0.82);
        column(j % 2 ? 0x4ab86b : 0xec8faa, x, 1.14, 0, 0.26, 1.22, 0.56);
      }
    });
    block(26, s * 8.6, 1.4, 3, 0x286884);
    block(29, s * 8, -2.54, 6, 0x28b2c5);
    block(30, s * 5.4, -6.8, 8, 0x68ceef);
  }
  const balloon = place(27, 8.6, 5.8, (box, column) => {
    box(wood, 0, 0, 0, 0.76, 0.53, 0.76);
    for (const s of [-1, 1]) column(slate, s * 0.31, 0.73, 0, 0.028, 1.37);
    column(0xea5647, 0, 1.91, 0, 1.24, 1.32, 0.37);
    column(cream, 0, 2.84, 0, 1.17, 0.57, 1.24);
    column(0xe55347, 0, 3.54, 0, 0.27, 0.87, 1.17);
  });
  place(28, -8.7, 6.97, (box, column) => {
    column(cream, 0, 1.05, 0, 1.17, 2.1);
    column(slate, 0, 2.14, 0, 1.35, 0.2);
    column(0x2995be, 0, 2.68, 0, 0.7, 0.92, 1.28);
    column(gold, 0, 3.18, 0, 0.13, 0.21, 0.76);
  });
  const people = Array.from({ length: 7 }, (_, i) =>
    place(21 + i, 0, 0, (box, column) => {
      column([0xe25854, 0x24a4bd, gold][i % 3], 0, 0.3, 0, 0.135, 0.44, 0.2);
      column(0xf6b080, 0, 0.65, 0, 0.16, 0.25);
      column(slate, 0, 0.805, 0, 0.1, 0.12, 0.19);
    }),
  );
  const skyway = add(
    home,
    new T.TorusGeometry(8.7, 0.07, 6, 80),
    0,
    5.24,
    0,
    new T.MeshBasicMaterial({ color: 0x8feaff }),
  );
  skyway.rotation.x = Math.PI / 2;
  const tram = place(30, 0, 0, (box) => {
    box(cream, 0, 0.2, 0, 1.56, 0.38, 0.48);
    box(0x24b7cf, 0, 0.29, 0, 1.42, 0.15, 0.51);
    box(gold, 0.79, 0.18, 0, 0.04, 0.12, 0.32);
  });
  return (level, t) => {
    for (const { level: n, mesh } of parts) mesh.visible = level >= n;
    skyway.visible = level >= 30;
    const angle = t * 0.43;
    tram.position.set(8.7 * Math.sin(angle), 5.31, 8.7 * Math.cos(angle));
    tram.rotation.y = angle;
    balloon.position.y = 6 + 0.55 * Math.sin(t * 0.83);
    yacht.position.y = -0.42 + 0.05 * Math.sin(t * 1.7);
    yacht.rotation.z = 0.065 * Math.sin(t * 1.4);
    people.forEach((m, i) => {
      const a = i * 2.4 + t * 0.32;
      m.position.set(
        2.42 * Math.cos(a),
        0.2 + 0.034 * Math.sin(i + 6 * t),
        8.35 + 1.94 * Math.sin(a),
      );
    });
  };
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

  const windows = { value: 0 };
  standard.onBeforeCompile = (shader) => {
    shader.uniforms.dusk = windows;
    shader.fragmentShader =
      "uniform float dusk;\n" +
      shader.fragmentShader.replace(
        "#include <opaque_fragment>",
        `
      if(vColor.r>.93 && vColor.g>.36 && vColor.g<.6 && vColor.b<.14)
        outgoingLight+=dusk*vec3(1.,.51,.1);
      #include <opaque_fragment>`,
      );
  };
  const home = islands[0].group;
  const houses = stages.map(([stage]) => add(home, residence(stage), 0, 0.15));
  const city = buildCity(home, add);
  const tower = add(
    home,
    model((box, column) => {
      column(0x288583, 0, 0.5, 0, 0.54, 1, 1);
      column(slate, 0, 0.035, 0, 1.01, 0.07, 1.08);
      column(gold, 0, 0.075, 0, 0.99, 0.018);
      column(gold, 0, 0.956, 0, 0.58, 0.014);
    }),
    0,
    0.15,
    0,
  );
  tower.name = "Core tower";
  const crown = add(
    home,
    model((box, column) => {
      column(slate, 0, -0.035, 0, 0.84, 0.22, 0.62);
      column(gold, 0, 0.1, 0, 0.86, 0.07);
    }),
  );
  crown.name = "Core platform";
  const garden = model((box, column) => {
    for (const s of [-1, 1]) {
      column(wood, 0.11 * s, 0.14, 0, 0.026, 0.28);
      column(0x368666, 0.11 * s, 0.32, 0, 0.02, 0.36, 0.15);
      column(0x89ca50, 0.11 * s, 0.45, 0, 0.01, 0.28, 0.12);
    }
  });
  const camp = model((box, column) => {
    lamp(box, column, 0.13, 0, 0, 0.94);
    box(wood, -0.06, 0.1, 0, 0.27, 0.055, 0.11);
    for (const x of [-0.16, 0.04]) box(slate, x, 0.05, 0, 0.035, 0.1, 0.08);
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
  const pagoda = model((box, column) => {
    for (let j = 0; j < 3; j++) {
      column(0xc3412a, 0, 0.15 + j * 0.27, 0, 0.24 - j * 0.035, 0.28);
      column(slate, 0, 0.34 + j * 0.27, 0, 0.105, 0.18, 0.39 - j * 0.05);
    }
    column(gold, 0, 1.04, 0, 0.008, 0.23, 0.043);
  });
  const settlements = islands.map((island, i) => {
    const reward = add(
      island.group,
      [garden, camp, outpost, pagoda][island.reward ?? 0],
      0,
      0,
      0,
      warm,
    );
    reward.scale.setScalar(i ? island.size * 0.76 : 3);
    reward.position.set(
      i ? -0.77 * island.size : -3.7,
      i ? 0.035 * island.size : 0.17,
      i ? 0.12 * island.size : 2,
    );
    if (island.reward >= 2)
      reward.position.set(
        -0.19 * island.size,
        0.018 * island.size,
        0.04 * island.size,
      );
    return { island, reward, i };
  });
  function bridge(axis, start, end, y, scale) {
    return add(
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
            0.54 * scale,
            0.07 * scale,
            ((end - start) / n) * 0.95,
          );
          if (j % 4 === 0)
            for (const side of [-1, 1]) {
              column(
                wood,
                0.24 * side * scale,
                y(f) + 0.08 * scale,
                z,
                0.032 * scale,
                0.29 * scale,
              );
              column(
                gold,
                0.24 * side * scale,
                y(f) + 0.24 * scale,
                z,
                0.038 * scale,
                0.045 * scale,
              );
            }
        }
      }),
    );
  }
  // One short crossing per pair. Measure the shoreline along the bridge axis.
  const crossings = [];
  const connected = new Set();
  for (const a of islands.slice(1)) {
    if (connected.has(a) || a.level % 2 === 0) continue;
    let best;
    for (const b of islands.slice(1)) {
      if (b.level !== a.level + 1 || connected.has(b)) continue;
      const delta = b.group.position.clone().sub(a.group.position);
      const distance = Math.hypot(delta.x, delta.z);
      const edge = ({ size, group }) =>
        (size * distance) /
        Math.hypot(delta.x / group.scale.x, delta.z / group.scale.z);
      const start = edge(a),
        end = distance - edge(b),
        gap = end - start;
      const scale = Math.min(a.size, b.size);
      if (
        gap < 0.46 * scale ||
        gap > 1.75 * scale ||
        Math.abs(delta.y) > gap * 0.45
      )
        continue;
      if (!best || gap < best.gap) best = { b, start, end, gap, scale, delta };
    }
    if (!best) continue;
    const { b, start, end, scale, delta } = best;
    const axis = new T.Group();
    axis.position.set(a.group.position.x, 0, a.group.position.z);
    axis.rotation.y = Math.atan2(delta.x, delta.z);
    scene.add(axis);
    const y = (f) =>
      T.MathUtils.lerp(a.elevation, b.elevation, f) +
      scale * (0.045 + 0.09 * Math.sin(f * Math.PI));
    const path = bridge(
      axis,
      start - 0.12 * scale,
      end + 0.12 * scale,
      y,
      scale * 0.45,
    );
    crossings.push({ a, b, path });
    connected.add(a);
    connected.add(b);
  }
  const links = islands.slice(1, 7).map((island, index) => {
    const axis = new T.Group();
    scene.add(axis);
    axis.rotation.y = Math.atan2(
      island.group.position.x,
      island.group.position.z,
    );
    const start = islands[0].size * 0.98,
      end = island.r - island.size * 0.68;
    const y = (f) => T.MathUtils.lerp(0.68, island.elevation + 0.055, f);
    const path = bridge(axis, start, end, y, 1);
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
  return (level, finds, night, dist, t = 0) => {
    city(level, t);
    windows.value = night;
    const houseLevel = Math.min(level, 20);
    const stage = stageAt(level);
    const factor = growthFactor(houseLevel);
    const width = 0.46 + 0.068 * (level - 1);
    const thickness = 1 + 0.046 * (level - 1);
    tower.scale.set(width, 0.69 + metre * (level - 1), width);
    crown.scale.set(width, thickness, width);
    crown.position.y = tower.position.y + tower.scale.y;
    houses.forEach((house, index) => {
      house.visible = index === stage;
      house.scale.set(
        0.78 * factor,
        0.96 + 0.03 * (houseLevel - 1),
        0.78 * factor,
      );
      house.position.set(stage < 5 ? -2.05 : 0, 0.15, stage < 5 ? -0.75 : 0);
    });
    warm.emissive.setRGB(0.43 * night, 0.24 * night, 0.03 * night);
    for (const { a, b, path } of crossings) {
      path.visible =
        level >= b.level &&
        a.group.visible &&
        b.group.visible &&
        a.body.visible &&
        b.body.visible;
    }
    for (const { path, bank, index } of links) {
      path.visible = level >= 3 && finds.has(islands[index + 1]);
      const f = islands[index + 1].met ? 1 : 0;
      bank.visible = path.visible && f > 0;
      bank.scale.set(f, 0.35 + 0.65 * f, 1);
    }
    for (const { island, reward, i } of settlements) {
      reward.visible = !!(
        island.group.visible &&
        island.body.visible &&
        finds.has(island)
      );
      if (!i) reward.position.z = 2 + factor;
    }
    return home.position.y + crown.position.y + 0.135 * thickness;
  };
}
