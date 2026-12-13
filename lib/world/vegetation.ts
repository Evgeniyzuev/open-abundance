import * as T from "three";

/** A pine rooted at y=0, one unit tall. Bake the same outline into a distant
 * island, or batch full-size trees along the trail. No textures or downloads. */
export function pineGeometry(distant = false, snow = false) {
  const positions: number[] = [],
    colors: number[] = [];
  const tint = new T.Color();
  const sides = distant ? 5 : 12;
  const tau = 2 * Math.PI;
  // A scalloped skirt of alternating branch tips, shaded underneath.
  function layer(base: number, radius: number, height: number, color: number, phase: number) {
    tint.setHex(color);
    for (let i = 0; i < sides; i++) {
      const point = (n: number) => {
        const a = (n * tau) / sides + phase;
        const tip = !distant && n % 2 === 0;
        const r = radius * (tip ? 1.08 : 0.9);
        return [r * Math.sin(a), base - (tip ? radius * 0.22 : 0), r * Math.cos(a)];
      };
      const a = point(i),
        b = point(i + 1);
      const vertex = (v: number[], shade: number) => {
        positions.push(...v);
        colors.push(tint.r * shade, tint.g * shade, tint.b * shade);
      };
      const shade = 0.82 + 0.1 * Math.cos(i * 2.4 + phase);
      vertex(a, shade);
      vertex(b, shade);
      vertex([0, base + height, 0], 1.16);
      if (!distant) {
        vertex(b, 0.5);
        vertex(a, 0.5);
        vertex([0, base + 0.035, 0], 0.65);
      }
    }
  }
  layer(0, 0.068, 0.51, 0x855634, 0);
  const levels = distant ? 3 : 4;
  for (let i = 0; i < levels; i++) {
    const k = i / (levels - 1),
      base = 0.2 + 0.5 * k,
      radius = 0.27 - 0.13 * k,
      height = 0.41 - 0.11 * k;
    layer(base, radius, height, [0x166154, 0x228260, 0x30995d, 0x62b971][Math.round(k * 3)], i * 0.91);
    if (snow) layer(base + 0.075, radius * 0.85, height - 0.07, 0xddf5ff, i * 0.91);
  }
  const geo = new T.BufferGeometry();
  geo.setAttribute("position", new T.Float32BufferAttribute(positions, 3));
  geo.setAttribute("color", new T.Float32BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  return geo;
}

export type GrassPatch = {
  x: number;
  y: number;
  z: number;
  s?: number;
  sy?: number;
  ry?: number;
  color?: T.ColorRepresentation;
};

/** Thin curved blades. Height and bending are relative to the local patch,
 * so the same material can run on a miniature and beside a full-sized hero. */
function blades(light: boolean) {
  const vertices: number[] = [],
    colors: number[] = [];
  for (let i = 0; i < (light ? 3 : 5); i++) {
    const a = 2.4 * i,
      x = Math.sin(a),
      z = Math.cos(a);
    const h = 0.36 + 0.15 * Math.sin(1.7 * i + 0.8);
    const add = (side: number, t: number) => {
      const r = 0.066 + 0.14 * t * t;
      vertices.push(x * r + z * side, t * h, z * r - x * side);
      colors.push(0.13 + 0.68 * t, 0.4 + 0.6 * t, 0.045 + 0.32 * t);
    };
    add(-0.043, 0);
    add(0.043, 0);
    if (!light) {
      add(-0.027, 0.57);
      add(-0.027, 0.57);
      add(0.043, 0);
      add(0.027, 0.57);
      add(-0.027, 0.57);
      add(0.027, 0.57);
    }
    add(0, 1);
  }
  const geo = new T.BufferGeometry();
  geo.setAttribute("position", new T.Float32BufferAttribute(vertices, 3));
  geo.setAttribute("color", new T.Float32BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  return geo;
}

export function grassField(patches: GrassPatch[], light: boolean, reduced: boolean) {
  const material = new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide });
  const clock = { value: 0 },
    walker = { value: new T.Vector3(0, -100, 0) };
  // All tufts share the same uniforms. Positions and the walker are in the
  // field's parent space. Transform wind back through each instance's yaw.
  if (!reduced) {
    material.customProgramCacheKey = () => "world-grass-v1";
    material.onBeforeCompile = (shader) => {
      shader.uniforms.windTime = clock;
      shader.uniforms.walker = walker;
      shader.vertexShader =
        "uniform float windTime;\nuniform vec3 walker;\n" +
        shader.vertexShader.replace(
          "#include <begin_vertex>",
          `
        #include <begin_vertex>
        vec3 root = instanceMatrix[3].xyz;
        float unitSize = max(0.001, length(instanceMatrix[1].xyz));
        float bend = position.y * position.y;
        vec3 away = (root - walker) / unitSize;
        float press = 1.0 - smoothstep(0.05, 0.94, length(away));
        float phase = dot(root.xz,vec2(0.86,0.54)) - windTime * 2.3;
        vec2 drift = vec2(0.44,0.19) * (sin(phase)+0.4*sin(phase*1.72+windTime));
        drift += away.xz * (press * 4.8);
        transformed.xz += bend * vec2(dot(drift,normalize(instanceMatrix[0].xz)),dot(drift,normalize(instanceMatrix[2].xz)));
        transformed.y *= 1.0-0.62*press;
      `
        );
    };
  }
  const mesh = new T.InstancedMesh(blades(light), material, patches.length);
  const transform = new T.Object3D(),
    tint = new T.Color();
  patches.forEach(({ x, y, z, s = 1, sy = s, ry = 0, color = 0xffffff }, i) => {
    transform.position.set(x, y, z);
    transform.scale.set(s, sy, s);
    transform.rotation.y = ry;
    transform.updateMatrix();
    mesh.setMatrixAt(i, transform.matrix);
    mesh.setColorAt(i, tint.set(color));
  });
  mesh.receiveShadow = true;
  return {
    mesh,
    update(seconds: number, actor: T.Vector3) {
      clock.value = seconds;
      walker.value.copy(actor);
    }
  };
}
