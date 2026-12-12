import * as T from "three";

// Eight curved shutters share a hinge at the south pole of the Core.
export function dusk(scene, core, orbit, halo, lamp, ring) {
  // Curl each blade along a circular arc. At night the arc matches the Core.
  const shell = new T.PlaneGeometry(1, 1, 12, 24);
  const seam = new T.PlaneGeometry(1, 1, 1, 24);
  const brass = new T.Color(0xe59032),
    blue = new T.Color(0x26457c);
  let previous = -1;
  function curl(geometry, f, edge) {
    const { position, uv } = geometry.attributes;
    for (let i = 0; i < position.count; i++) {
      const u = uv.getY(i),
        v = uv.getX(i);
      const side = edge ? -1 + 0.065 * v : 2 * v - 1;
      const theta = 0.1 + u * (Math.PI - 0.21);
      const angle = 0.04 + 0.79 * u;
      const width = 0.244 * Math.pow(Math.sin(Math.PI * u), 0.8);
      const r = 0.526 * Math.sin(theta);
      const x = T.MathUtils.lerp(
        1.09 * Math.sin(angle),
        r * Math.cos(side * 0.358),
        f,
      );
      const y = T.MathUtils.lerp(
        1.09 * (1 - Math.cos(angle)) + 0.31 * width * side * side,
        0.526 * (1 - Math.cos(theta)),
        f,
      );
      const z = T.MathUtils.lerp(width * side, r * Math.sin(side * 0.358), f);
      position.setXYZ(i, x, y, z);
    }
    position.needsUpdate = true;
    geometry.computeVertexNormals();
    geometry.computeBoundingSphere();
  }
  const enamel = new T.MeshStandardMaterial({
    color: 0x26457c,
    roughness: 0.36,
    metalness: 0.31,
    side: T.DoubleSide,
  });
  const trim = new T.MeshBasicMaterial({ color: 0xc89952, side: T.DoubleSide });
  trim.polygonOffset = true;
  trim.polygonOffsetFactor = -1;
  trim.polygonOffsetUnits = -1;
  for (let i = 0; i < 8; i++) {
    const axis = new T.Group();
    core.add(axis);
    axis.rotation.y = (i * Math.PI) / 4;
    const hinge = new T.Group();
    axis.add(hinge);
    hinge.position.y = -0.526;
    hinge.add(new T.Mesh(shell, enamel), new T.Mesh(seam, trim));
  }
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
    if (previous !== f) {
      curl(shell, f, false);
      curl(seam, f, true);
      enamel.color.copy(brass).lerp(blue, f);
      enamel.emissive.setRGB(0.22 * (1 - f), 0.064 * (1 - f), 0.005 * (1 - f));
      trim.color.setHex(0xffe699).lerp(new T.Color(0xc89952), f);
      previous = f;
    }
    lamp.intensity = night ? 0 : 0.86 * (1 - f);
    halo.visible = !night;
    halo.material.opacity = 0.45 * (1 - f);
    orbit.position.y = 0.23;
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
