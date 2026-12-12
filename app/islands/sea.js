import * as T from "three";

// Distances measured in map units. Each annulus has 6 disks occupying about 1/4 of its area.
export const reach = (level) => 5.5 * 2 ** (level - 1);
export function band(level, slot) {
  const radius = reach(level);
  const angle =
    ((133 +
      60 * slot +
      30 * ((level - 1) % 2) +
      9 * Math.floor((level - 1) / 2)) *
      Math.PI) /
    180;
  const r = radius * (0.75 + 0.032 * Math.sin(level * 73 + slot * 5));
  return {
    angle,
    r,
    size: radius * (0.166 + 0.019 * Math.cos(slot * 2.7 + level)),
  };
}

export function sea(scene) {
  const uniforms = {
    time: { value: 0 },
    range: { value: 1 },
    scale: { value: 1 },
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
 uniform float time,range,scale;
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
 uniform float time;
 varying vec2 coord;
 void main(){
  float a=atan(coord.y,coord.x);
  float r=length(coord)+.018*sin(9.*a+time)+.012*cos(15.*a);
  float foam=1.-smoothstep(.003,.019,abs(r-.73-.016*sin(time*1.7+a*3.)));
  vec3 c=mix(vec3(.13,.96,.88),vec3(1.),foam*.84);
  gl_FragColor=vec4(c,(1.-smoothstep(.65,1.,r))*.92);
 }`,
  });
  return {
    coast,
    update(t, radius, extent) {
      ocean.scale.setScalar(extent);
      uniforms.scale.value = extent;
      uniforms.range.value = radius;
      uniforms.time.value = t;
    },
  };
}
