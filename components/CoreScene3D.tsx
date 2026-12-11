"use client";

import { X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { coreSceneLook, coreSceneQuality, energyRate, type CoreSceneQuality } from "@/lib/coreScene";
import { computeCoreTicker } from "@/lib/coreTicker";
import { trackProductEvent } from "@/lib/productAnalytics";

const TEXT = {
  ru: { title: "Твоё ядро", level: "уровень", perSecond: "в секунду", today: "сегодня", hint: "Крути пальцем, приближай двумя. Тапни по ядру.", tap: "Ядро растёт от действий. Задание дня ждёт.", go: "К заданиям", close: "Закрыть", noGl: "Этот телефон не показывает 3D. Ядро живёт на экране Core." },
  en: { title: "Your Core", level: "level", perSecond: "per second", today: "today", hint: "Drag to turn, pinch to zoom. Tap the Core.", tap: "Core grows from actions. Today's task is waiting.", go: "To tasks", close: "Close", noGl: "This phone can't show 3D. Your Core lives on the Core screen." }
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
export default function CoreScene3D({ balance, level, reinvestPercent, locale, onClose }: { balance: number; level: number; reinvestPercent: number; locale: string; onClose: () => void }) {
  const mount = useRef<HTMLDivElement | null>(null);
  const [noGl, setNoGl] = useState(false);
  const [tapped, setTapped] = useState(false);
  const [now, setNow] = useState(() => new Date());
  const text = TEXT[locale === "ru" ? "ru" : "en"];

  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 100);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    const host = mount.current;
    if (!host) return;
    trackProductEvent("core_scene_opened", { level });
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
      renderer = new THREE.WebGLRenderer({ antialias: quality.tier !== "low", alpha: true, powerPreference: "high-performance" });
    } catch {
      setNoGl(true);
      return;
    }
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, quality.pixelRatio));
    renderer.setSize(host.clientWidth, host.clientHeight);
    host.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(45, host.clientWidth / host.clientHeight, 0.1, 200);
    const home = new THREE.Vector3(0, 0.6, 6.2);
    camera.position.copy(home);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.enablePan = false;
    controls.minDistance = 3;
    controls.maxDistance = 11;
    controls.autoRotate = !reduced;
    controls.autoRotateSpeed = 0.6;

    const sprite = glowTexture();
    const coreColor = new THREE.Color(look.color);
    const hotColor = new THREE.Color(look.hot);

    // The Core: a noisy, breathing sphere with a fresnel rim.
    const uniforms = { uTime: { value: 0 }, uPulse: { value: 0 }, uTurb: { value: look.turbulence }, uColor: { value: coreColor }, uHot: { value: hotColor } };
    const coreMaterial = new THREE.ShaderMaterial({
      uniforms,
      vertexShader: `${NOISE}
        uniform float uTime; uniform float uPulse; uniform float uTurb;
        varying vec3 vNormal; varying vec3 vView; varying float vNoise;
        void main(){
          float n = snoise(normal * 1.6 + vec3(uTime * 0.35));
          float n2 = snoise(normal * 4.0 - vec3(uTime * 0.6)) * 0.35;
          vNoise = n + n2;
          vec3 p = position + normal * (vNoise * 0.08 * uTurb + uPulse * 0.18);
          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          vNormal = normalize(normalMatrix * normal);
          vView = normalize(-mv.xyz);
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: `
        uniform vec3 uColor; uniform vec3 uHot; uniform float uPulse;
        varying vec3 vNormal; varying vec3 vView; varying float vNoise;
        void main(){
          float fres = pow(1.0 - max(dot(vNormal, vView), 0.0), 2.2);
          vec3 base = mix(uColor, uHot, smoothstep(-0.4, 0.9, vNoise));
          vec3 col = base * (0.75 + 0.5 * smoothstep(0.2, 1.0, vNoise)) + uHot * fres * 0.9 + vec3(uPulse * 0.45);
          col = col / (1.0 + col * 0.35);
          gl_FragColor = vec4(col * 1.25, 1.0);
        }`
    });
    const core = new THREE.Mesh(new THREE.IcosahedronGeometry(1, quality.detail), coreMaterial);
    core.scale.setScalar(look.size);
    scene.add(core);

    // Corona: additive glow sprites around the Core.
    const glows: THREE.Sprite[] = [];
    for (const [scale, opacity] of [[3.0, 0.45], [5.0, 0.16]] as const) {
      const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: sprite, color: hotColor, transparent: true, opacity: opacity * look.glow, blending: THREE.AdditiveBlending, depthWrite: false }));
      glow.scale.setScalar(scale * look.size);
      glows.push(glow);
      scene.add(glow);
    }

    // Energy: particles that leave the surface at the pace of the real income.
    const max = quality.particles;
    const positions = new Float32Array(max * 3);
    const velocities = new Float32Array(max * 3);
    const ages = new Float32Array(max).fill(99);
    const energyGeometry = new THREE.BufferGeometry();
    energyGeometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    const energy = new THREE.Points(energyGeometry, new THREE.PointsMaterial({ map: sprite, color: hotColor, size: 0.16, transparent: true, opacity: 1, blending: THREE.AdditiveBlending, depthWrite: false }));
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

    // A slow dust disc and far stars for depth.
    const dustCount = quality.dust;
    const dustPositions = new Float32Array(dustCount * 3);
    for (let i = 0; i < dustCount; i += 1) {
      const radius = 1.8 + Math.random() * 2.6;
      const angle = Math.random() * Math.PI * 2;
      dustPositions.set([Math.cos(angle) * radius, (Math.random() - 0.5) * 0.18, Math.sin(angle) * radius], i * 3);
    }
    const dustGeometry = new THREE.BufferGeometry();
    dustGeometry.setAttribute("position", new THREE.BufferAttribute(dustPositions, 3));
    const dust = new THREE.Points(dustGeometry, new THREE.PointsMaterial({ map: sprite, color: new THREE.Color("#b9a6ff"), size: 0.05, transparent: true, opacity: 0.7, blending: THREE.AdditiveBlending, depthWrite: false }));
    dust.rotation.x = 0.35;
    dust.scale.setScalar(look.size);
    scene.add(dust);

    const starPositions = new Float32Array(quality.stars * 3);
    for (let i = 0; i < quality.stars; i += 1) {
      const direction = new THREE.Vector3(Math.random() * 2 - 1, Math.random() * 2 - 1, Math.random() * 2 - 1).normalize().multiplyScalar(40 + Math.random() * 40);
      starPositions.set([direction.x, direction.y, direction.z], i * 3);
    }
    const starGeometry = new THREE.BufferGeometry();
    starGeometry.setAttribute("position", new THREE.BufferAttribute(starPositions, 3));
    const stars = new THREE.Points(starGeometry, new THREE.PointsMaterial({ color: 0xffffff, size: 0.18, transparent: true, opacity: 0.8, depthWrite: false }));
    scene.add(stars);

    // Shock ring for the tap.
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.985, 1, 96), new THREE.MeshBasicMaterial({ color: hotColor, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, depthWrite: false }));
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
      setTapped(true);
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
      const breathe = 1 + Math.sin(uniforms.uTime.value * 1.3) * 0.015 + uniforms.uPulse.value * 0.08;
      core.scale.setScalar(look.size * breathe);
      core.rotation.y += dt * 0.15;
      glows.forEach((glow, index) => glow.scale.setScalar((index ? 5.0 : 3.0) * look.size * (breathe + uniforms.uPulse.value * 0.15)));
      dust.rotation.y += dt * 0.08;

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
  }, [balance, level]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => { if (event.key === "Escape") onClose(); };
    window.addEventListener("keydown", onKey);
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { window.removeEventListener("keydown", onKey); document.body.style.overflow = previous; };
  }, [onClose]);

  const ticker = computeCoreTicker({ balance, reinvestPercent, now });
  const money = (value: number, decimals: number) => `$${value.toLocaleString(locale === "ru" ? "ru-RU" : "en-US", { minimumFractionDigits: decimals, maximumFractionDigits: decimals })}`;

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
