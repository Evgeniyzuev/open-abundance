import * as T from "three";

// Eight curved shutters share a hinge at the south pole of the Core.
export function dusk(scene, core, orbit, halo, lamp, ring) {
  const shell = new T.SphereGeometry(
    0.526,
    8,
    22,
    Math.PI - 0.358,
    0.716,
    0.11,
    Math.PI - 0.21,
  ).translate(0, 0.526, 0);
  const enamel = new T.MeshStandardMaterial({
    color: 0x26457c,
    roughness: 0.36,
    metalness: 0.31,
    side: T.DoubleSide,
  });
  const trim = new T.MeshBasicMaterial({ color: 0xc89952, side: T.DoubleSide });
  const seam = new T.SphereGeometry(
    0.53,
    2,
    22,
    Math.PI - 0.359,
    0.023,
    0.11,
    Math.PI - 0.21,
  ).translate(0, 0.526, 0);
  const petals = Array.from({ length: 8 }, (_, i) => {
    const axis = new T.Group();
    core.add(axis);
    axis.rotation.y = (i * Math.PI) / 4;
    const hinge = new T.Group();
    axis.add(hinge);
    hinge.position.y = -0.526;
    hinge.add(new T.Mesh(shell, enamel), new T.Mesh(seam, trim));
    return hinge;
  });
  const gold = new T.Color(0xffe476),
    amber = new T.Color(0xe98939);
  const bugs = new T.BufferGeometry();
  const coords = new Float32Array(54 * 3);
  bugs.setAttribute("position", new T.BufferAttribute(coords, 3));
  const swarm = new T.Points(
    bugs,
    new T.PointsMaterial({
      color: 0xffef89,
      size: 0.083,
      transparent: true,
      depthWrite: false,
    }),
  );
  swarm.frustumCulled = false;
  scene.add(swarm);
  let closed = 0;
  return (night, dt, t, reduced, dist) => {
    closed = reduced
      ? Number(night)
      : T.MathUtils.clamp(closed + (night ? 1 : -1) * dt * 0.92, 0, 1);
    const f = T.MathUtils.smoothstep(closed, 0, 1);
    for (const p of petals) {
      p.visible = f > 0;
      p.scale.setScalar(0.52 + 0.48 * f);
      p.rotation.z = -1.42 * (1 - f);
    }
    lamp.intensity = night ? 0 : 0.86 * (1 - f);
    halo.visible = !night;
    halo.material.opacity = 0.67 * (1 - f);
    orbit.visible = f < 0.6;
    if (!reduced) orbit.rotation.y += dt * (0.66 - 0.58 * f);
    core.material.color
      .copy(gold)
      .lerp(amber, f)
      .multiplyScalar(1 - f * (0.16 + 0.13 * Math.sin(t * 2.6)));
    ring.visible = !night;
    swarm.visible = night && dist < 115;
    if (swarm.visible) {
      for (let i = 0; i < 54; i++) {
        const a = i * 2.4 + t * 0.075,
          r = 3.1 + (i % 13) * 0.63;
        coords[i * 3] = r * Math.sin(a) + 0.21 * Math.sin(t + i);
        coords[i * 3 + 1] = 1.31 + 0.46 * Math.cos(t * 1.4 + i);
        coords[i * 3 + 2] = r * Math.cos(a);
      }
      bugs.attributes.position.needsUpdate = true;
      swarm.material.opacity = 0.75 + 0.21 * Math.sin(2 * t);
    }
    return f;
  };
}
