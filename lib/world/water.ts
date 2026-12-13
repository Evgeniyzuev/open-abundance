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
        vec3 pool = mix(vec3(.016,.32,.61), vec3(.19,.89,.76), shore);
        pool += waterLight(coord*9., time, 0.) + .25*foam + .025*wave;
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
