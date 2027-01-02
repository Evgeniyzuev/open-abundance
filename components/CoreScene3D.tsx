"use client";

import { Maximize2, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { coreSceneLook, coreSceneQuality, energyRate, type CoreSceneQuality } from "@/lib/coreScene";
import { computeCoreTicker } from "@/lib/coreTicker";
import { trackProductEvent } from "@/lib/productAnalytics";
import { getSoundsEnabled } from "@/lib/ui/sound";

const TEXT = {
  ru: { title: "Твоё ядро", level: "уровень", perSecond: "в секунду", today: "сегодня", hint: "Крути пальцем, приближай двумя. Тапни по ядру.", expand: "Ядро в 3D", tap: "Ядро растёт от действий. Задание дня ждёт.", go: "К заданиям", close: "Закрыть", noGl: "Этот телефон не показывает 3D. Ядро живёт на экране «Ядро (Core)»." },
  en: { title: "Your Core", level: "level", perSecond: "per second", today: "today", hint: "Drag to turn, pinch to zoom. Tap the Core.", expand: "Core in 3D", tap: "Core grows from actions. Today's task is waiting.", go: "To tasks", close: "Close", noGl: "This phone can't show 3D. Your Core lives on the Core screen." }
};

const NOISE = `
vec3 mod289(vec3 x){return x-floor(x*(1.0/289.0))*289.0;}
vec4 mod289(vec4 x){return x-floor(x*(1.0/289.0))*289.0;}
vec4 permute(vec4 x){return mod289(((x*34.0)+1.0)*x);}
vec4 taylorInvSqrt(vec4 r){return 1.79284291400159-0.85373472095314*r;}
float snoise(vec3 v){
  const vec2 C=vec2(1.0/6.0,1.0/3.0);const vec4 D=vec4(0.0,0.5,1.0,2.0);
  vec3 i=floor(v+dot(v,C.yyy));vec3 x0=v-i+dot(i,C.xxx);
  vec3 g=step(x0.yzx,x0.xyz);vec3 l=1.0-g;vec3 i1=min(g.xyz,l.zxy);vec3 i2=max(g.xyz,l.zxy);
  vec3 x1=x0-i1+C.xxx;vec3 x2=x0-i2+C.yyy;vec3 x3=x0-D.yyy;i=mod289(i);
  vec4 p=permute(permute(permute(i.z+vec4(0.0,i1.z,i2.z,1.0))+i.y+vec4(0.0,i1.y,i2.y,1.0))+i.x+vec4(0.0,i1.x,i2.x,1.0));
  float n_=0.142857142857;vec3 ns=n_*D.wyz-D.xzx;vec4 j=p-49.0*floor(p*ns.z*ns.z);
  vec4 x_=floor(j*ns.z);vec4 y_=floor(j-7.0*x_);vec4 x=x_*ns.x+ns.yyyy;vec4 y=y_*ns.x+ns.yyyy;vec4 h=1.0-abs(x)-abs(y);
  vec4 b0=vec4(x.xy,y.xy);vec4 b1=vec4(x.zw,y.zw);vec4 s0=floor(b0)*2.0+1.0;vec4 s1=floor(b1)*2.0+1.0;vec4 sh=-step(h,vec4(0.0));
  vec4 a0=b0.xzyw+s0.xzyw*sh.xxyy;vec4 a1=b1.xzyw+s1.xzyw*sh.zzww;
  vec3 p0=vec3(a0.xy,h.x);vec3 p1=vec3(a0.zw,h.y);vec3 p2=vec3(a1.xy,h.z);vec3 p3=vec3(a1.zw,h.w);
  vec4 norm=taylorInvSqrt(vec4(dot(p0,p0),dot(p1,p1),dot(p2,p2),dot(p3,p3)));p0*=norm.x;p1*=norm.y;p2*=norm.z;p3*=norm.w;
  vec4 m=max(0.6-vec4(dot(x0,x0),dot(x1,x1),dot(x2,x2),dot(x3,x3)),0.0);m=m*m;
  return 42.0*dot(m*m,vec4(dot(p0,x0),dot(p1,x1),dot(p2,x2),dot(p3,x3)));
}`;

/** A soft round sprite drawn on a canvas, so the scene needs no image files. */
function glowTexture(): THREE.Texture {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 64;
  const context = canvas.getContext("2d");
  if (context) {
    const gradient = context.createRadialGradient(32, 32, 0, 32, 32, 32);
    gradient.addColorStop(0, "rgba(255,255,255,1)");
    gradient.addColorStop(0.25, "rgba(255,255,255,0.75)");
    gradient.addColorStop(1, "rgba(255,255,255,0)");
    context.fillStyle = gradient;
    context.fillRect(0, 0, 64, 64);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

/** A short soft «whoom» made by Web Audio; only after a tap, as browsers require. */
function playPulse(audio: { context: AudioContext | null }) {
  if (!getSoundsEnabled()) return;
  try {
    const Context = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Context) return;
    audio.context ??= new Context();
    const context = audio.context;
    const now = context.currentTime;
    const gain = context.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(0.22, now + 0.04);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 1.1);
    gain.connect(context.destination);
    for (const [frequency, type] of [[110, "sine"], [165, "triangle"], [440, "sine"]] as const) {
      const oscillator = context.createOscillator();
      oscillator.type = type;
      oscillator.frequency.setValueAtTime(frequency * 1.6, now);
      oscillator.frequency.exponentialRampToValueAtTime(frequency, now + 0.5);
      const part = context.createGain();
      part.gain.value = frequency > 300 ? 0.15 : 0.5;
      oscillator.connect(part).connect(gain);
      oscillator.start(now);
      oscillator.stop(now + 1.2);
    }
  } catch {
    // Silent is fine.
  }
}

/**
 * «Ядро в 3D» (Evgen, 2026-12-11): the person's Core as a living star. Size, colour and turbulence follow the
 * level; the energy stream follows the real Core income; a tap makes it pulse. Everything is drawn by code
 * (shaders and particles), loaded only when opened; weak phones get a lighter scene.
 */
/**
 * Full screen (default) or embedded at the top of the Core sheet (`embedded`): the embedded scene has no HUD,
 * no zoom and no scroll lock, only the orb you can turn and tap, plus a button that opens the full scene.
 */
export default function CoreScene3D({ balance, level, reinvestPercent, locale, onClose, embedded = false, onExpand }: { balance: number; level: number; reinvestPercent: number; locale: string; onClose: () => void; embedded?: boolean; onExpand?: () => void }) {
  const mount = useRef<HTMLDivElement | null>(null);
  const [noGl, setNoGl] = useState(false);
  const [tapped, setTapped] = useState(false);
  const [now, setNow] = useState(() => new Date());
  const text = TEXT[locale === "ru" ? "ru" : "en"];

  useEffect(() => {
    if (embedded) return;
    const timer = window.setInterval(() => setNow(new Date()), 100);
    return () => window.clearInterval(timer);
  }, [embedded]);

  useEffect(() => {
    const host = mount.current;
    if (!host) return;
    trackProductEvent("core_scene_opened", { level, embedded });
    const reduced = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
    const quality: CoreSceneQuality = coreSceneQuality({
      cores: navigator.hardwareConcurrency ?? 4,
      memory: (navigator as unknown as { deviceMemory?: number }).deviceMemory ?? 4,
      saveData: Boolean((navigator as unknown as { connection?: { saveData?: boolean } }).connection?.saveData),
      reduced,
      width: window.innerWidth
    });
    const look = coreSceneLook(level);

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: "high-performance" });
    } catch {
      setNoGl(true);
      return;
    }
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, quality.pixelRatio));
    renderer.setSize(host.clientWidth, host.clientHeight);
    host.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(45, host.clientWidth / host.clientHeight, 0.1, 200);
    const home = embedded ? new THREE.Vector3(0, 0.4, 4.6) : new THREE.Vector3(0, 0.6, 6.2);
    camera.position.copy(home);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.enablePan = false;
    controls.minDistance = 3;
    controls.maxDistance = 11;
    controls.autoRotate = !reduced;
    controls.autoRotateSpeed = 0.6;
    controls.enableZoom = !embedded;

    const sprite = glowTexture();
    const coolColor = new THREE.Color(look.color);
    const warmColor = new THREE.Color(look.warm);

    // The Core: a glass sphere with a swirling two-colour nebula and a bright heart, ray-marched in the shader.
    const uniforms = {
      uTime: { value: 0 },
      uPulse: { value: 0 },
      uEnergy: { value: look.energy },
      uDensity: { value: look.density },
      uCool: { value: coolColor },
      uWarm: { value: warmColor },
      uCam: { value: new THREE.Vector3() }
    };
    const coreMaterial = new THREE.ShaderMaterial({
      uniforms,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      vertexShader: `
        varying vec3 vPos; varying vec3 vWNormal; varying vec3 vWView;
        void main(){
          vPos = position;
          vec4 w = modelMatrix * vec4(position, 1.0);
          vWNormal = normalize(mat3(modelMatrix) * normal);
          vWView = cameraPosition - w.xyz;
          gl_Position = projectionMatrix * viewMatrix * w;
        }`,
      fragmentShader: `${NOISE}
        #define STEPS ${quality.steps}
        uniform float uTime; uniform float uPulse; uniform float uEnergy; uniform float uDensity;
        uniform vec3 uCool; uniform vec3 uWarm; uniform vec3 uCam;
        varying vec3 vPos; varying vec3 vWNormal; varying vec3 vWView;
        mat2 rot(float a){ float c = cos(a); float s = sin(a); return mat2(c, -s, s, c); }
        void main(){
          vec3 ro = vPos;
          vec3 rd = normalize(vPos - uCam);
          float stepLen = max(0.0, -2.0 * dot(ro, rd)) / float(STEPS);
          vec3 col = vec3(0.0);
          for (int i = 0; i < STEPS; i++) {
            vec3 p = ro + rd * (float(i) + 0.5) * stepLen;
            float r = length(p);
            vec3 q = p;
            q.xz = rot(uTime * 0.22 + r * 2.8) * q.xz;
            float n = snoise(q * 1.9 + vec3(0.0, uTime * 0.12, 0.0));
            float fil = pow(1.0 - abs(n), 7.0);
            float n2 = snoise(q * 4.4 - vec3(uTime * 0.18));
            fil += pow(1.0 - abs(n2), 14.0) * 0.6;
            float side = smoothstep(-0.35, 0.35, q.x * 0.9 + q.y * 0.45 + n * 0.25);
            vec3 c = mix(uCool, uWarm, side);
            float shell = smoothstep(1.0, 0.5, r);
            col += c * fil * shell * uDensity * stepLen * 1.7;
            col += mix(uWarm, vec3(1.0), 0.65) * exp(-r * r * 48.0) * stepLen * 2.4 * (uEnergy + uPulse * 1.5);
          }
          col *= uEnergy + uPulse * 0.7;
          vec3 N = normalize(vWNormal);
          vec3 V = normalize(vWView);
          float ndv = max(dot(N, V), 0.0);
          float fres = pow(1.0 - ndv, 3.0);
          col += mix(uCool, vec3(1.0), 0.55) * fres * 0.85;
          vec3 L = normalize(vec3(-0.55, 0.75, 0.6));
          float spec = pow(max(dot(reflect(-L, N), V), 0.0), 90.0);
          col += vec3(spec * 0.95) + mix(uCool, vec3(1.0), 0.7) * pow(max(dot(reflect(-L, N), V), 0.0), 14.0) * 0.22;
          float caustic = smoothstep(0.08, 0.0, abs(ndv - 0.2)) * 0.1;
          col += uWarm * caustic;
          col += mix(uCool, uWarm, 0.5) * 0.03;
          gl_FragColor = vec4(col, 1.0);
        }`
    });
    const core = new THREE.Mesh(new THREE.SphereGeometry(1, 96, 64), coreMaterial);
    core.scale.setScalar(look.size);
    scene.add(core);

    // Light: a small bright heart and a soft cool halo behind the glass.
    const heart = new THREE.Sprite(new THREE.SpriteMaterial({ map: sprite, color: warmColor.clone().lerp(new THREE.Color("#ffffff"), 0.6), transparent: true, opacity: 0.7, blending: THREE.AdditiveBlending, depthWrite: false }));
    scene.add(heart);
    const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: sprite, color: coolColor, transparent: true, opacity: 0.16, blending: THREE.AdditiveBlending, depthWrite: false }));
    scene.add(halo);

    // Orbits: thin precise rings with a light node running on each; more orbits with the level.
    const orbitGroup = new THREE.Group();
    const nodes: Array<{ sprite: THREE.Sprite; radius: number; speed: number; phase: number; holder: THREE.Object3D }> = [];
    const tilts: Array<[number, number]> = [[1.25, 0.25], [-0.85, 0.9], [0.35, -1.15]];
    for (let index = 0; index < look.rings; index += 1) {
      const radius = 1.38 + index * 0.24;
      const points: THREE.Vector3[] = [];
      for (let step = 0; step <= 256; step += 1) {
        const angle = (step / 256) * Math.PI * 2;
        points.push(new THREE.Vector3(Math.cos(angle) * radius, 0, Math.sin(angle) * radius));
      }
      const holder = new THREE.Object3D();
      holder.rotation.set(tilts[index][0], tilts[index][1], 0);
      const color = index % 2 ? warmColor : coolColor;
      holder.add(new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(points), new THREE.LineBasicMaterial({ color, transparent: true, opacity: 0.42, blending: THREE.AdditiveBlending, depthWrite: false })));
      const node = new THREE.Sprite(new THREE.SpriteMaterial({ map: sprite, color: color.clone().lerp(new THREE.Color("#ffffff"), 0.5), transparent: true, opacity: 1, blending: THREE.AdditiveBlending, depthWrite: false }));
      node.scale.setScalar(0.16);
      holder.add(node);
      nodes.push({ sprite: node, radius, speed: 0.5 - index * 0.12, phase: index * 2.1, holder });
      orbitGroup.add(holder);
    }
    orbitGroup.scale.setScalar(look.size);
    scene.add(orbitGroup);

    // Energy: particles that leave the surface at the pace of the real income.
    const max = quality.particles;
    const positions = new Float32Array(max * 3);
    const velocities = new Float32Array(max * 3);
    const ages = new Float32Array(max).fill(99);
    const energyGeometry = new THREE.BufferGeometry();
    energyGeometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    const energy = new THREE.Points(energyGeometry, new THREE.PointsMaterial({ map: sprite, color: warmColor, size: 0.07, transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending, depthWrite: false }));
    energy.frustumCulled = false; // positions move every frame, the first bounding sphere would hide them
    scene.add(energy);
    let cursor = 0;
    const emit = (count: number, speed: number) => {
      for (let index = 0; index < count; index += 1) {
        const i = cursor;
        cursor = (cursor + 1) % max;
        const direction = new THREE.Vector3(Math.random() * 2 - 1, Math.random() * 2 - 1, Math.random() * 2 - 1).normalize();
        positions.set([direction.x * look.size, direction.y * look.size, direction.z * look.size], i * 3);
        velocities.set([direction.x * speed, direction.y * speed, direction.z * speed], i * 3);
        ages[i] = 0;
      }
    };

    // Far stars for depth.
    const starPositions = new Float32Array(quality.stars * 3);
    for (let i = 0; i < quality.stars; i += 1) {
      const direction = new THREE.Vector3(Math.random() * 2 - 1, Math.random() * 2 - 1, Math.random() * 2 - 1).normalize().multiplyScalar(40 + Math.random() * 40);
      starPositions.set([direction.x, direction.y, direction.z], i * 3);
    }
    const starGeometry = new THREE.BufferGeometry();
    starGeometry.setAttribute("position", new THREE.BufferAttribute(starPositions, 3));
    const stars = new THREE.Points(starGeometry, new THREE.PointsMaterial({ color: 0xffffff, size: 0.14, transparent: true, opacity: 0.55, depthWrite: false }));
    scene.add(stars);

    // Shock ring for the tap.
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.985, 1, 96), new THREE.MeshBasicMaterial({ color: coolColor.clone().lerp(new THREE.Color("#ffffff"), 0.5), transparent: true, opacity: 0, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, depthWrite: false }));
    scene.add(ring);
    let ringAge = 99;

    const audio: { context: AudioContext | null } = { context: null };
    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    let down: { x: number; y: number; t: number } | null = null;
    let lastTap = 0;
    const onDown = (event: PointerEvent) => { down = { x: event.clientX, y: event.clientY, t: performance.now() }; };
    const onUp = (event: PointerEvent) => {
      if (!down) return;
      const moved = Math.hypot(event.clientX - down.x, event.clientY - down.y);
      const quick = performance.now() - down.t < 350;
      down = null;
      if (moved > 8 || !quick) return;
      const time = performance.now();
      if (time - lastTap < 320) {
        camera.position.copy(home);
        controls.target.set(0, 0, 0);
        lastTap = 0;
        return;
      }
      lastTap = time;
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.set(((event.clientX - rect.left) / rect.width) * 2 - 1, -((event.clientY - rect.top) / rect.height) * 2 + 1);
      raycaster.setFromCamera(pointer, camera);
      if (!raycaster.intersectObject(core).length) return;
      uniforms.uPulse.value = 1;
      ringAge = 0;
      ring.lookAt(camera.position);
      emit(Math.min(max / 3, 60), 2.2);
      playPulse(audio);
      try { navigator.vibrate?.(15); } catch { /* none */ }
      if (!embedded) setTapped(true);
      trackProductEvent("core_scene_tap", {});
    };
    renderer.domElement.addEventListener("pointerdown", onDown);
    renderer.domElement.addEventListener("pointerup", onUp);

    const onResize = () => {
      camera.aspect = host.clientWidth / host.clientHeight;
      camera.updateProjectionMatrix();
      renderer.setSize(host.clientWidth, host.clientHeight);
    };
    window.addEventListener("resize", onResize);

    const rate = energyRate(balance) * quality.energyScale;
    let carry = 0;
    let frame = 0;
    let last = performance.now();
    let running = true;
    const tick = () => {
      if (!running) return;
      frame = requestAnimationFrame(tick);
      const time = performance.now();
      const dt = Math.min(0.05, (time - last) / 1000);
      last = time;
      uniforms.uTime.value += dt * (reduced ? 0.4 : 1);
      uniforms.uPulse.value = Math.max(0, uniforms.uPulse.value - dt * 1.8);
      const breathe = 1 + Math.sin(uniforms.uTime.value * 1.3) * 0.01 + uniforms.uPulse.value * 0.05;
      core.scale.setScalar(look.size * breathe);
      core.updateMatrixWorld();
      uniforms.uCam.value.copy(camera.position);
      core.worldToLocal(uniforms.uCam.value);
      heart.scale.setScalar(look.size * (0.5 + Math.sin(uniforms.uTime.value * 2.1) * 0.03 + uniforms.uPulse.value * 0.8));
      halo.scale.setScalar(look.size * (3.4 + uniforms.uPulse.value * 0.6));
      orbitGroup.rotation.y += dt * 0.12;
      nodes.forEach((node) => {
        const angle = uniforms.uTime.value * node.speed + node.phase;
        node.sprite.position.set(Math.cos(angle) * node.radius, 0, Math.sin(angle) * node.radius);
      });
      carry += rate * dt;
      const count = Math.floor(carry);
      if (count > 0) { emit(count, 0.7 + Math.random() * 0.5); carry -= count; }
      for (let i = 0; i < max; i += 1) {
        if (ages[i] > 6) { positions[i * 3 + 1] = 9999; continue; }
        ages[i] += dt;
        positions[i * 3] += velocities[i * 3] * dt;
        positions[i * 3 + 1] += velocities[i * 3 + 1] * dt;
        positions[i * 3 + 2] += velocities[i * 3 + 2] * dt;
        velocities[i * 3] *= 0.992;
        velocities[i * 3 + 1] *= 0.992;
        velocities[i * 3 + 2] *= 0.992;
      }
      energyGeometry.attributes.position.needsUpdate = true;

      if (ringAge < 1.2) {
        ringAge += dt;
        const k = ringAge / 1.2;
        ring.scale.setScalar(look.size * (1.05 + k * 1.5));
        (ring.material as THREE.MeshBasicMaterial).opacity = (1 - k) * (1 - k) * 0.7;
      }
      controls.update();
      renderer.render(scene, camera);
    };
    tick();

    const onVisibility = () => {
      if (document.hidden) { running = false; cancelAnimationFrame(frame); }
      else if (!running) { running = true; last = performance.now(); tick(); }
    };
    document.addEventListener("visibilitychange", onVisibility);

    return () => {
      running = false;
      cancelAnimationFrame(frame);
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("resize", onResize);
      renderer.domElement.removeEventListener("pointerdown", onDown);
      renderer.domElement.removeEventListener("pointerup", onUp);
      controls.dispose();
      scene.traverse((object) => {
        const mesh = object as THREE.Mesh;
        mesh.geometry?.dispose();
        const material = mesh.material as THREE.Material | THREE.Material[] | undefined;
        (Array.isArray(material) ? material : material ? [material] : []).forEach((item) => item.dispose());
      });
      sprite.dispose();
      renderer.dispose();
      renderer.domElement.remove();
      void audio.context?.close().catch(() => undefined);
    };
  }, [balance, level, embedded]);

  useEffect(() => {
    if (embedded) return;
    const onKey = (event: KeyboardEvent) => { if (event.key === "Escape") onClose(); };
    window.addEventListener("keydown", onKey);
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { window.removeEventListener("keydown", onKey); document.body.style.overflow = previous; };
  }, [onClose, embedded]);

  const ticker = computeCoreTicker({ balance, reinvestPercent, now });
  const money = (value: number, decimals: number) => `$${value.toLocaleString(locale === "ru" ? "ru-RU" : "en-US", { minimumFractionDigits: decimals, maximumFractionDigits: decimals })}`;

  if (embedded) {
    return (
      <div className="core-scene core-scene--embedded">
        <div ref={mount} className="core-scene-canvas" />
        {noGl ? null : (
          <button type="button" className="core-scene-expand" onClick={onExpand}><Maximize2 size={14} /> {text.expand}</button>
        )}
      </div>
    );
  }

  return (
    <div className="core-scene" role="dialog" aria-modal="true" aria-label={text.title}>
      <div ref={mount} className="core-scene-canvas" />
      <div className="core-scene-top">
        <div>
          <small>{text.title} · {text.level} {level}</small>
          <strong>{money(balance, balance < 10 ? 2 : 0)}</strong>
        </div>
        <button type="button" className="core-scene-close" aria-label={text.close} onClick={onClose}><X size={22} /></button>
      </div>
      {noGl ? <p className="core-scene-nogl">{text.noGl}</p> : null}
      <div className="core-scene-bottom">
        <div className="core-scene-ticker">
          <b>+{money(ticker.perSecond, ticker.decimals)}</b> <span>{text.perSecond}</span>
          <i>{text.today} +{money(ticker.today, Math.max(2, ticker.decimals - 2))}</i>
        </div>
        {tapped ? (
          <div className="core-scene-tap">
            <span>{text.tap}</span>
            <button type="button" onClick={() => { onClose(); window.dispatchEvent(new CustomEvent("oa:open-tab", { detail: { main: "challenges" } })); }}>{text.go}</button>
          </div>
        ) : <p className="core-scene-hint">{text.hint}</p>}
      </div>
    </div>
  );
}
