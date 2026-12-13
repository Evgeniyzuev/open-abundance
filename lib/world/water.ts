import * as T from "three";

// Shared by the ocean and the small pools. Coordinates are on the horizontal water plane.
// Fade subpixel glints at overview distance instead of letting them flicker.
export const waterLight = /* glsl */ `
  vec3 waterLight(vec2 p, float time, float night) {
    float t = time * .52;
    float w = sin(p.x*.47 + p.y*2. + t + sin(p.y*.65))
            + sin(p.y*3.1 - p.x*.54 - t) + cos(p.x*.7 + p.y + t);
    float detail = 1. - smoothstep(.3, 1.1, length(fwidth(p)));
    float shine = smoothstep(2.36, 2.98, w);
    vec3 tint = mix(vec3(1., .98, .83), vec3(.45, .68, 1.), night);
    return detail * (.015*w + tint * shine * mix(.32, .14, night));
  }
`;

/** One opaque surface, no reflection render target. Circle UVs keep the shallows on the bank
 * even when a pool is stretched. The impact point is in UV space centred on the pool. */
export function springWater(radius: number, depth: number, impact: number) {
  const material = new T.ShaderMaterial({
    fog: true,
    uniforms: {
      ...T.UniformsUtils.clone(T.UniformsLib.fog),
      time: { value: 0 },
      impact: { value: impact },
    },
    vertexShader: `
      varying vec2 coord;
      #include <fog_pars_vertex>
      void main() {
        coord = uv * 2. - 1.;
        vec4 mvPosition = modelViewMatrix * vec4(position, 1.);
        gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader: `
      varying vec2 coord;
      uniform float time, impact;
      #include <fog_pars_fragment>
      ${waterLight}
      void main() {
        float r = length(coord);
        float d = length(coord - vec2(0., impact));
        float wave = sin(27.*d - time*3.6);
        float foam = smoothstep(.78, 1., wave) * (1.-smoothstep(.05, .96, d));
        float shore = smoothstep(.45, 1., r + .02*wave);
        // Warped light bands on the bed and a broken white rim, in one pass.
        vec2 bed = coord * 12. + .8 * sin(coord.yx * 8. + time * .65);
        float lattice = sin(bed.x + time*.34) + cos(bed.y - time*.45) + .43*sin(bed.x + bed.y);
        float detail = 1. - smoothstep(.08, .55, length(fwidth(bed)));
        float glimmer = (1. - smoothstep(.01,.21,abs(lattice))) * detail;
        float edge = smoothstep(.90,.99,r + .025*sin(coord.x*24.+time) + .012*wave);
        vec3 pool = mix(vec3(.007,.16,.31), vec3(.09,.74,.66), shore);
        pool += waterLight(coord*9., time, 0.) + .22*foam + .017*wave;
        pool += vec3(.48,.97,.94) * (glimmer*(.06+.16*shore) + .42*edge);
        pool = mix(pool,vec3(.83,.99,1.),.78*(1.-smoothstep(.02,.24,d+.022*wave)));
        gl_FragColor = vec4(pool, 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        #include <fog_fragment>
      }`,
  });
  const mesh = new T.Mesh(new T.CircleGeometry(1, 40), material);
  mesh.rotation.x = -Math.PI / 2;
  mesh.scale.set(radius, depth, 1);
  return mesh;
}
