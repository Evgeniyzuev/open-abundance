import type { PortraitSet } from "./novaCharacters";

// The 640×960 café drawings share landmarks. Keep the café still and
// limit expression changes to the eyes and mouth, inside the jawline.
const vert='attribute vec2 v;void main(){gl_Position=vec4(v,0.,1.);}'
const frag=`precision highp float;
uniform sampler2D calm,smile,laugh,blink,greeting,handMask,tease;
uniform float time,s,l,b,j,wink,wave,angle,tongue,speech;
vec2 uv(vec2 p){return p/vec2(640.,960.);}
float zone(vec2 q,vec2 c,vec2 r){return 1.-smoothstep(.72,1.,length((q-c)/r));}
void main(){
vec2 p=vec2(gl_FragCoord.x,960.-gl_FragCoord.y);
float t=time;
float breath=sin(t*1.72-.8);
float head=zone(p,vec2(341,232),vec2(158,198));
float body=zone(p,vec2(331,483),vec2(256,308));
float arms=zone(p,vec2(252,518),vec2(163,143));
float collar=zone(p,vec2(354,413),vec2(220,123));
vec2 q=p;
float tilt=.009*sin(t*1.5)+.043*s-.085*l+.017*j;
q-=head*(vec2(1.7*sin(t*1.5)+3.*s-5.*l,-2.*breath-4.*s-7.*l+5.*j)+tilt*vec2(280.-p.y,p.x-340.));
q.y+=mix(body*(2.5*breath+2.*s+4.*l-3.*j),1.2*breath-4.*l+1.6*j,arms)*(1.-head);
q.x-=collar*(p.x-335.)*.009*(breath+l)*(1.-arms);
float steam=zone(p,vec2(251,398),vec2(34,54));
q.x+=steam*6.*sin(t*3.1+p.y*.092);
q.y+=steam*4.*sin(t*2.7+p.y*.06);
vec3 color=texture2D(calm,uv(q)).rgb;
if(q.x>230.&&q.x<453.&&q.y>151.&&q.y<369.){
vec2 e=q;
float mouth=zone(q,vec2(348.,304.),vec2(55.,42.));
float face=zone(q,vec2(346.,249.),vec2(99.,104.));
float eyes=zone(q,vec2(337.,231.),vec2(93.,38.));
float a=smoothstep(.15,.83,s);
float m=smoothstep(.36,.67,s);
float h=smoothstep(.37,.63,l);
float shut=smoothstep(.15,.26,l);
float grin=clamp(s+.17*l,0.,1.);
vec2 d=vec2(-1.,-3.)*eyes;
vec2 z=vec2(-5.,-4.)*face;
z.y+=mouth*(6.+j*3.);z.x-=mouth*2.;
vec2 base=e-s*d-l*z;
vec2 u=base+d;
vec2 v=u+z;
float center=301.-.16*(q.x-348.);
float dy=q.y-center;
float open=1.+mouth*((1.-grin)*.64-l*.12);
u.y+=dy*(open-1.);
v.y+=mouth*(dy*(.44*(1.-l)-.16*j));
base.x-=mouth*(q.x-348.)*.12*s;
vec3 c0=texture2D(calm,uv(base)).rgb;
vec3 c1=texture2D(smile,uv(u)).rgb;
vec3 c2=texture2D(laugh,uv(v)).rgb;
vec3 expr=mix(c0,c1,mix(a,m,mouth));
expr=mix(expr,c2,mix(h,shut,eyes));
if(speech>0.){
  float lips=zone(q,vec2(347.,304.),vec2(46.,29.));
  expr=mix(expr,mix(c1,c2,speech),lips*min(1.,speech*2.));
}
if(tongue>0.){
  float lips=zone(q,vec2(347.,306.),vec2(47.,31.));
  vec2 lipUV=q+vec2(0.,max(q.y-302.,0.)*.65*(1.-tongue));
  expr=mix(expr,texture2D(tease,uv(lipUV)).rgb,lips*tongue);
}
vec4 lids=texture2D(blink,uv(q));
expr=mix(expr,lids.rgb,max(b,wink*(1.-smoothstep(324.,345.,q.x)))*lids.a*(1.-shut));
float mask=max(eyes,max(face,mouth));
float chin=342.-.73*abs(q.x-350.);
mask*=1.-smoothstep(chin-10.,chin,q.y);
color=mix(color,expr,mask);
}
// Use the original café and animated face. Replace only the pose around
// the cup and the raised arm. The cuff anchors the wrist at (492, 412).
if(wave>0.){
  float sleeve=zone(p,vec2(413,610),vec2(237,262));
  float cup=zone(p,vec2(300,541),vec2(134,117));
  float cuff=zone(p,vec2(493,470),vec2(71,79))*smoothstep(402.,419.,p.y);
  // Keep the new sleeve and cup still. Behind the moving fingers the
  // original portrait supplies the unobstructed hair and café.
  float fixedPose=max(cuff,max(cup,sleeve*smoothstep(405.,421.,p.y)));
  color=mix(color,texture2D(greeting,uv(p)).rgb,wave*fixedPose);
  vec2 wrist=vec2(492.,412.);
  float theta=angle*(1.-smoothstep(375.,410.,p.y));
  vec2 sampleAt=wrist+mat2(cos(theta),sin(theta),-sin(theta),cos(theta))*(p-wrist);
  float palm=texture2D(handMask,uv(sampleAt)).a;
  color=mix(color,texture2D(greeting,uv(sampleAt)).rgb,wave*palm);
}
gl_FragColor=vec4(color,1.);
}`
;

export const WAVE_IMAGE = "/characters/alina/wave.webp";
export const TEASE_IMAGE = "/characters/alina/tease.webp";
export type Reaction = "calm" | "smile" | "laugh" | "wave" | "wink" | "tongue";
export type Gesture = "hello" | "tease";

export function chooseReaction(action: Gesture, previous?: Reaction): Reaction {
  if (action === "hello" && !previous) return "wave";
  if (action === "tease" && (!previous || previous === "wave")) return "tongue";
  const pool: Reaction[] = action === "hello"
    ? ["wave", "wave", "smile", "wink"]
    : ["tongue", "laugh", "laugh", "wink"];
  const choices = pool.filter(item => item !== previous);
  return choices[Math.floor(Math.random() * choices.length)];
}
const smooth = (x: number) => x <= 0 ? 0 : x >= 1 ? 1 : x*x*(3-2*x);

export function animateAlina(canvas: HTMLCanvasElement, set: PortraitSet, failed: () => void, interactive = false, mouthLevel: () => number = () => 0) {
  const gl = canvas.getContext("webgl", { alpha: false, antialias: false });
  if (!gl) return;
  const program = gl.createProgram();
  if (!program) return;
  const textures: WebGLTexture[] = [];
  const buffer = gl.createBuffer();
  let disposed = false, frame = 0, visible = false, ready = false;
  let time = 0, last = 0, start = 0;
  let smile = 0, laugh = 0, bounce = 0, wave = 0, angle = 0, wink = 0, tongue = 0;
  let target: Reaction = "calm";
  let from = { smile, laugh, bounce, wave, angle, wink, tongue };

  function react(next: Reaction) {
    from = { smile, laugh, bounce, wave, angle, wink, tongue };
    target = next;
    start = time;
  }
  for (const [type, source] of [[gl.VERTEX_SHADER, vert], [gl.FRAGMENT_SHADER, frag]] as const) {
    const shader = gl.createShader(type);
    if (!shader) continue;
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
    gl.deleteShader(shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    gl.deleteProgram(program);
    gl.deleteBuffer(buffer);
    return;
  }
  gl.useProgram(program);
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1,-1,3,-1,-1,3]), gl.STATIC_DRAW);
  const position = gl.getAttribLocation(program, "v");
  gl.enableVertexAttribArray(position);
  gl.vertexAttribPointer(position, 2, gl.FLOAT, false, 0, 0);
  const uniforms = ["time","s","l","b","j","wink","wave","angle","tongue","speech"].map(name => gl.getUniformLocation(program, name));
  const tick = (now: number) => {
    frame = requestAnimationFrame(tick);
    if (now - last < 32) return;
    time += Math.min(.075, (now-last)/1000);
    last = now;
    const age = time - start;
    const smileWeight = smooth(age/.38), laughWeight = smooth(age/.27);
    smile = from.smile*(1-smileWeight) + (target === "calm" ? 0 : smileWeight);
    laugh = from.laugh*(1-laughWeight) + (target === "laugh" ? smooth((age-.24)/.28)*(1-smooth((age-1.42)/.51)) : 0);
    bounce = from.bounce*(1-laughWeight) + laugh*Math.sin((age-.41)*16.4)*Math.max(0,.97-.31*age)*laughWeight;
    const greeting = target === "wave";
    const waving = smooth((age-.15)/.18);
    wave = greeting ? waving : from.wave*(1-smooth(age/.15));
    angle = greeting ? .12*Math.sin((age-.33)*10)*waving*(1-smooth((age-1.42)/.38)) : from.angle*wave;
    wink = target === "wink" ? smooth((age-.28)/.09)*(1-smooth((age-.68)/.11)) : from.wink*(1-smooth(age/.1));
    tongue = target === "tongue" ? smooth((age-.29)/.14)*(1-smooth((age-1.11)/.18)) : from.tongue*(1-smooth(age/.12));
    const distance = Math.min(Math.abs(time%7.3-1.33), Math.abs(time%7.3-4.79));
    const blink = (1-smooth((distance-.034)/.063))*(1-smooth(laugh*6))*(target === "wink" ? 0 : 1);
    [time,smile,laugh,blink,bounce,wink,wave,angle,tongue,mouthLevel()].forEach((value,i) => gl.uniform1f(uniforms[i],value));
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    canvas.style.opacity = "1";
  };
  const sync = () => {
    cancelAnimationFrame(frame);
    if (ready && visible && !document.hidden && !disposed) frame = requestAnimationFrame(tick);
  };
  const observer = new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; sync(); });
  observer.observe(canvas);
  document.addEventListener("visibilitychange", sync);
  canvas.addEventListener("webglcontextlost", failed);
  const sources = [set.frames.calm,set.frames.smile,set.frames.laugh,set.blink];
  if (interactive) sources.push(WAVE_IMAGE, "/characters/alina/hand-mask.svg", TEASE_IMAGE);
  Promise.all(sources.map(async src => {
    const image = new Image();
    image.src = src;
    await image.decode();
    return image;
  })).then(images => {
    if (disposed) return;
    images.forEach((image,i) => {
      const texture = gl.createTexture();
      if (!texture) throw Error("Texture allocation failed");
      textures.push(texture);
      gl.activeTexture(gl.TEXTURE0+i);
      gl.bindTexture(gl.TEXTURE_2D,texture);
      for (const key of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D,key,gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
      gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,image);
      gl.uniform1i(gl.getUniformLocation(program,["calm","smile","laugh","blink","greeting","handMask","tease"][i]),i);
    });
    if (gl.getError() !== gl.NO_ERROR) throw Error("Texture upload failed");
    ready = true;
    sync();
  }).catch(() => { if (!disposed) failed(); });
  return { react, dispose() {
    disposed = true;
    cancelAnimationFrame(frame);
    observer.disconnect();
    document.removeEventListener("visibilitychange",sync);
    canvas.removeEventListener("webglcontextlost", failed);
    textures.forEach(texture => gl.deleteTexture(texture));
    gl.deleteBuffer(buffer);
    gl.deleteProgram(program);
    canvas.style.opacity = "0";
  }};
}
