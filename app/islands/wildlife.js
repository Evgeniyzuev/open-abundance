import * as T from "three";
import {
  birdBodyGeometry,
  birdWingGeometry,
  makeBird,
  slimeGeometry,
  butterflyTexture,
} from "../../components/trail/trailActors";
import { chestBase, chestLid } from "../../components/trail/trailProps";
import { mushroomGeometry } from "../../components/trail/trailWorld";

// One detailed foreground habitat, moved to the island under inspection.
export function wildlife(scene) {
  const habitat = new T.Group();
  scene.add(habitat);
  const painted = new T.MeshLambertMaterial({ vertexColors: true });
  const mesh = (parent, g, m, x = 0, y = 0, z = 0) => {
    const o = new T.Mesh(g, m);
    o.position.set(x, y, z);
    parent.add(o);
    return o;
  };
  const color = (c) => new T.MeshLambertMaterial({ color: c });
  const chest = new T.Group();
  habitat.add(chest);
  chest.position.set(0.5, 0.041, 0.5);
  chest.rotation.y = -0.55;
  chest.scale.setScalar(0.32);
  mesh(chest, chestBase(), painted);
  const lid = mesh(chest, chestLid(), painted, 0, 0.46, -0.3);
  const grass = [],
    colors = [];
  for (let i = 0; i < 1350; i++) {
    const a = i * 2.39996,
      r = 0.5 + (0.47 * ((i * 731) % 997)) / 997,
      x = r * Math.sin(a),
      z = r * Math.cos(a);
    if (Math.abs(x) < 0.14 && z > 0) continue;
    const h = 0.025 + 0.052 * (0.5 + 0.5 * Math.sin(i * 12.7));
    grass.push(
      x - 0.009,
      0.012,
      z,
      x + 0.009,
      0.012,
      z,
      x + 0.012 * Math.sin(i),
      h,
      z + 0.014,
    );
    colors.push(0.07, 0.28, 0.035, 0.18, 0.45, 0.05, 0.69, 0.88, 0.18);
  }
  const blades = new T.BufferGeometry();
  blades.setAttribute("position", new T.Float32BufferAttribute(grass, 3));
  blades.setAttribute("color", new T.Float32BufferAttribute(colors, 3));
  const meadow = mesh(
    habitat,
    blades,
    new T.MeshBasicMaterial({ vertexColors: true, side: T.DoubleSide }),
  );
  const sphere = new T.SphereGeometry(1, 12, 8),
    dark = color(0x28213d),
    white = color(0xffffff),
    green = color(0x7ad03e);
  const ball = (parent, m, x, y, z, r, h = r, d = r) => {
    const o = mesh(parent, sphere, m, x, y, z);
    o.scale.set(r, h, d);
    return o;
  };
  // The habitat follows the camera. Only the picked slots belong to each island.
  const picked = new WeakMap();
  const mushroom = mushroomGeometry();
  const petal = color(0xff84bb),
    pollen = color(0xffcf39);
  const plants = [
    [-0.78, 0.31],
    [0.82, 0.16],
    [0.27, 0.85],
    [-0.23, 0.86],
    [-0.82, -0.15],
    [0.76, -0.34],
  ].map(([x, z], slot) => {
    const plant = new T.Group();
    habitat.add(plant);
    plant.position.set(x, 0.025, z);
    if (slot % 2 === 0) {
      mesh(plant, mushroom, painted).scale.setScalar(0.79);
    } else {
      ball(plant, green, 0, 0.077, 0, 0.014, 0.095, 0.014);
      ball(plant, green, 0.031, 0.072, 0, 0.051, 0.022, 0.024).rotation.z =
        0.51;
      for (let j = 0; j < 6; j++) {
        const a = (j * Math.PI) / 3;
        ball(
          plant,
          petal,
          0.064 * Math.cos(a),
          0.16,
          0.064 * Math.sin(a),
          0.054,
          0.031,
          0.039,
        ).rotation.y = -a;
      }
      ball(plant, pollen, 0, 0.182, 0, 0.042);
    }
    return plant;
  });
  const point = new T.Vector3();
  function pick(ray, item, viewportHeight) {
    let best = -1,
      distance = Infinity;
    plants.forEach((plant, i) => {
      if (!plant.visible) return;
      point.set(0, 0.14, 0).applyMatrix4(plant.matrixWorld);
      const depth = point.distanceTo(ray.ray.origin);
      const miss = ray.ray.distanceToPoint(point) / depth;
      const tolerance =
        (14 * 2 * Math.tan(T.MathUtils.degToRad(ray.camera.fov / 2))) /
        viewportHeight;
      if (
        miss < distance &&
        miss < Math.max(tolerance, (0.114 * habitat.scale.x) / depth)
      ) {
        best = i;
        distance = miss;
      }
    });
    if (best < 0) return false;
    const slots = picked.get(item) ?? new Set();
    slots.add(best);
    picked.set(item, slots);
    plants[best].visible = false;
    return best % 2 === 0 ? "mushroom" : "flower";
  }
  const slime = new T.Group(),
    frog = new T.Group();
  habitat.add(slime, frog);
  const skin = color(0x8381ff);
  mesh(slime, slimeGeometry(), skin);
  const traits = [0, 1, 2].map(() => new T.Group());
  slime.add(...traits);
  for (const s of [-1, 1]) {
    ball(traits[0], green, s * 0.083, 0.423, 0, 0.068, 0.17, 0.052).rotation.z =
      -s * 0.82;
    ball(
      traits[1],
      color(0x68f5e1),
      s * 0.304,
      0.15,
      0,
      0.17,
      0.058,
      0.11,
    ).rotation.z = s * 0.48;
    ball(traits[2], white, s * 0.147, 0.42, 0, 0.082, 0.24, 0.084).rotation.z =
      -s * 0.19;
    ball(
      traits[2],
      color(0xfaa1bc),
      s * 0.154,
      0.466,
      0.059,
      0.044,
      0.143,
      0.037,
    ).rotation.z = -s * 0.19;
  }
  ball(traits[1], white, 0, 0.402, 0, 0.066);
  ball(traits[1], white, 0.062, 0.536, 0, 0.044);

  slime.scale.setScalar(0.45);
  slime.position.set(-0.37, 0.05, 0.49);
  frog.position.set(-0.54, 0.06, 0.69);
  frog.rotation.y = 0.55;
  ball(frog, green, 0, 0, 0, 0.089, 0.07, 0.092);
  for (const sign of [-1, 1]) {
    ball(slime, dark, sign * 0.109, 0.166, 0.273, 0.033, 0.052, 0.03);
    ball(slime, white, sign * 0.109, 0.185, 0.3, 0.012);
    ball(
      slime,
      color(0xff99ae),
      sign * 0.19,
      0.103,
      0.252,
      0.047,
      0.021,
      0.015,
    );
    ball(frog, white, sign * 0.05, 0.056, 0.038, 0.036);
    ball(frog, dark, sign * 0.05, 0.058, 0.068, 0.018);
    ball(frog, green, sign * 0.083, -0.018, 0.027, 0.039, 0.025, 0.071);
  }
  const birds = [],
    flies = [],
    body = birdBodyGeometry(),
    wing = birdWingGeometry(),
    texture = butterflyTexture();
  for (let i = 0; i < 4; i++) {
    const bird = makeBird(body, wing, "#fffbee", 0.54);
    habitat.add(bird.group);
    birds.push(bird);
    const fly = new T.Sprite(
      new T.SpriteMaterial({
        map: texture,
        color: [0xff6996, 0xffd12a, 0x52dfff, 0xff9348][i],
        depthWrite: false,
      }),
    );
    habitat.add(fly);
    flies.push(fly);
  }
  const crystal = mesh(
    chest,
    new T.OctahedronGeometry(0.2),
    new T.MeshBasicMaterial({ color: 0x5efaff }),
    0,
    0.93,
    0,
  );
  crystal.scale.y = 1.5;
  let opened = false,
    hop = -10,
    clock = 0,
    previous;
  const rayTargets = [slime, frog, chest];
  return {
    texture,
    interact(ray, item, viewportHeight) {
      if (!habitat.visible || item !== previous) return false;
      const hit = ray
        .intersectObjects(rayTargets, true)
        .find(({ object }) => object.parent.visible);
      if (!hit) return pick(ray, item, viewportHeight);
      if (hit.object.parent === chest) {
        opened = true;
        return "chest";
      } else hop = clock;
      return hit.object.parent === frog ? true : "friend";
    },
    update(item, t, near, found, level) {
      habitat.visible = near;
      if (!near) return;
      if (previous !== item) {
        plants.forEach((plant, i) => {
          plant.visible = !picked.get(item)?.has(i);
        });
        opened = found;
        previous = item;
        hop = -10;
        meadow.visible = item.species === 0;
        skin.color.setHex([0x8381ff, 0x22bddd, 0xc0e2ff][item.species]);
        traits.forEach((g, i) => (g.visible = i === item.species));
      }
      habitat.position.copy(item.group.position);
      habitat.scale
        .copy(item.group.scale)
        .multiplyScalar(item.level ? item.size : 3.6);
      if (!item.level) {
        habitat.position.y += 0.16;
        habitat.position.z += 0.6 + level * 0.22;
      }
      clock = t;
      lid.rotation.x = opened ? -1.35 : 0;
      crystal.visible = opened;
      crystal.rotation.y = t;
      crystal.position.y = 0.95 + 0.08 * Math.sin(3 * t);
      slime.rotation.y = 0.27 * Math.sin(t * 1.7);
      slime.position.y =
        (item.species === 1 ? 0.088 + 0.066 * Math.sin(t * 3) : 0) +
        0.05 +
        0.018 * Math.sin(t * 3) +
        0.24 * Math.max(0, 1 - (t - hop) * 1.8);
      frog.position.y =
        0.07 +
        0.14 * Math.max(0, Math.sin(t * 2) - 0.76) * 4 +
        0.18 * Math.max(0, 1 - (t - hop) * 2);
      birds.forEach(({ group, wingL, wingR }, i) => {
        const a = t * 0.5 + i * 1.7;
        group.position.set(
          Math.sin(a) * 1.36,
          1.1 + 0.17 * Math.sin(a * 3),
          Math.cos(a) * 1.36,
        );
        group.rotation.y = a + Math.PI / 2;
        wingL.rotation.z = wingR.rotation.z = 0.55 * Math.sin(7 * t + i);
        const f = flies[i];
        f.position.set(
          0.7 * Math.sin(a * 1.4),
          0.27 + 0.11 * Math.cos(3 * a),
          0.45 + 0.32 * Math.sin(2 * a),
        );
        f.scale.set(0.09 * (0.65 + 0.35 * Math.sin(13 * t + i)), 0.09, 1);
      });
    },
  };
}
