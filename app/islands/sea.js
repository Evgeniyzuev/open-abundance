import * as T from "three";

// Logical radius is the level. Model coordinates use 5.5 Three.js units per map unit.
export const MAX_LEVEL = 30;
export const UNIT = 5.5;
export const reach = (level) => level;
export const worldRadius = (level) => reach(level) * UNIT;
export const HOME_SIZE = 12.1;
export const slots = (level) => (level < 3 ? 0 : level < 15 ? 6 : 8);
export function band(level, slot) {
  const count = slots(level);
  const angle =
    ((133 +
      (slot * 360) / count +
      (level - 1) * 23 +
      (level >= 15 ? -0.5 - 7 * (level - 15) : 0)) *
      Math.PI) /
    180;
  const r =
    UNIT *
    (level -
      (level === 3 ? 0.22 : 0.5) +
      0.035 * Math.sin(level * 73 + slot * 5));
  const size =
    (level >= 13 && level <= 15 ? 0.92 : 1) *
    UNIT *
    Math.sqrt((2 * level - 1) / (4 * count)) *
    (1 + 0.075 * Math.cos(slot * 2.7 + level));
  const elongated = (level + slot) % 3 === 0;
  const long = elongated ? 1.54 : 1.26;
  const short = elongated ? 0.93 : 1.12;
  const alongX = (level + slot) % 2 === 0;
  return {
    angle,
    r,
    size: size * 1.14,
    sx: (alongX ? long : short) / 1.14,
    sz: (alongX ? short : long) / 1.14,
  };
}

export function sea(scene) {
  const uniforms = {
    time: { value: 0 },
    range: { value: 1 },
    scale: { value: 1 },
    night: { value: 0 },
  };
  const vertexShader = `
 varying vec2 coord;
 void main(){
  coord=uv*2.-1.;
  gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
 }`;
  const ocean = new T.Mesh(
    new T.PlaneGeometry(2, 2),
    new T.ShaderMaterial({
      uniforms,
      vertexShader,
      fragmentShader: `
 uniform float time,range,scale,night;
 varying vec2 coord;
 void main(){
  vec2 p=coord*scale;
  float d=length(p);
  vec2 q=coord*310.;
  float t=time*.52;
  float w=sin(q.x*.47+q.y*2.+t+sin(q.y*.65))+sin(q.y*3.1-q.x*.54-t)+cos(q.x*.7+q.y+t);
  float caustic=smoothstep(2.42,2.95,w);
  float depth=.5+.24*sin(.35*q.x+.15*q.y+t*.5)+.19*cos(.49*q.y+t*.3);
  vec3 water=mix(vec3(.035,.38,.68),vec3(.07,.77,.82),depth);
  float veil=smoothstep(.94,1.08,d/range);
  water=mix(water,vec3(.45,.61,.77)+depth*.12,veil);
  water+=caustic*.22+.015*w;
  water=mix(water,vec3(.86,.95,1.),smoothstep(.15,.83,length(coord)));
  water=mix(water,water*vec3(.18,.31,.52)+vec3(.025,.025,.11)+caustic*.12,night);
  gl_FragColor=vec4(water,1.);
 }`,
    }),
  );
  ocean.rotation.x = -Math.PI / 2;
  scene.add(ocean);
  const coast = new T.ShaderMaterial({
    uniforms,
    vertexShader,
    transparent: true,
    depthWrite: false,
    fragmentShader: `
 uniform float time,night;
 varying vec2 coord;
 void main(){
  float a=atan(coord.y,coord.x);
  float r=length(coord)+.018*sin(9.*a+time)+.012*cos(15.*a);
  float foam=1.-smoothstep(.003,.019,abs(r-.73-.016*sin(time*1.7+a*3.)));
  vec3 c=mix(vec3(.13,.96,.88),vec3(1.),foam*.84);
  gl_FragColor=vec4(c*(1.-night*.5),(1.-smoothstep(.65,1.,r))*.92);
 }`,
  });
  return {
    coast,
    update(t, radius, extent, night) {
      uniforms.night.value = night;
      ocean.scale.setScalar(extent);
      uniforms.scale.value = extent;
      uniforms.range.value = radius;
      uniforms.time.value = t;
    },
  };
}
