import * as T from "three";
import { disposeScene } from "@/lib/world/resources";
import {
  worldQuality,
  resolutionGovernor,
  startWorldLoop,
} from "@/lib/world/runtime";
import { skyLight } from "@/lib/world/skyLight";
import {
  performancePose,
  syllable,
  voiceShape,
  type Mood,
  type Routine,
} from "@/lib/world/performance";
import { avatar } from "./avatar";

export function studio(
  host: HTMLElement,
  audio: HTMLAudioElement,
  fail: () => void,
) {
  const quality = worldQuality();
  const renderer = new T.WebGLRenderer({ alpha: true, antialias: true });
  host.appendChild(renderer.domElement);
  const scene = new T.Scene(),
    camera = new T.OrthographicCamera(-2, 2, 3, -3, 0.1, 30);
  const lights = skyLight(scene, "sea");
  lights.sun.position.set(-3, 6, 9);
  lights.ambient.intensity = 2.1;
  const edge = new T.DirectionalLight("#ffc6eb", 3);
  edge.position.set(1, 2, -3);
  scene.add(edge);
  const update = avatar(scene);
  const base = new T.Mesh(
    new T.CylinderGeometry(1.95, 1.98, 0.14, 64),
    new T.MeshStandardMaterial({ color: "#e4daff" }),
  );
  base.position.y = -0.09;
  scene.add(base);
  for (const s of [-1, 1]) {
    const shadow = new T.Mesh(
      new T.CircleGeometry(0.4, 32),
      new T.MeshBasicMaterial({
        transparent: true,
        opacity: 0.23,
        color: "#502875",
      }),
    );
    shadow.rotation.x = -Math.PI / 2;
    shadow.scale.y = 0.68;
    shadow.position.set(s * 0.33, -0.01, 0.07);
    scene.add(shadow);
  }
  let ratio = quality.pixelRatio;
  const resize = () => {
    if (!host.clientWidth || !host.clientHeight) return;
    renderer.setPixelRatio(ratio);
    renderer.setSize(host.clientWidth, host.clientHeight);
  };
  resize();
  let context: AudioContext | undefined, analyser: AnalyserNode | undefined;
  let gain: GainNode | undefined;
  let muted = false;
  const bins = new Uint8Array(512);
  let routine: Routine = "portrait",
    stage = false,
    reaction: Mood | undefined,
    until = 0;
  let bpm = 120,
    demo = true,
    motion = !quality.reduced;
  let clock = 0,
    focus = 1,
    open = 0,
    round = 0;
  let dirty = true,
    lastTime = 0;
  const loop = startWorldLoop(
    host,
    (dt, time) => {
      lastTime = time;
      if (!dirty && (audio.paused || !motion) && !reaction) return;
      dirty = false;
      if (reaction && time >= until) reaction = undefined;
      const beat = (audio.currentTime * bpm) / 60;
      if (motion && !audio.paused) clock = beat;
      let shape = { open: 0, round: 0 };
      if (motion && !audio.paused) {
        if (demo) shape = syllable(beat);
        else if (analyser && context) {
          analyser.getByteFrequencyData(bins);
          shape = voiceShape(bins, context.sampleRate / analyser.fftSize);
        }
      }
      const ease = demo || !motion || audio.paused ? 1 : 1 - Math.exp(-dt * 23);
      open += (shape.open - open) * ease;
      round += (shape.round - round) * ease;
      const pose = performancePose(
        clock,
        routine,
        reaction ?? (!motion ? "smile" : undefined),
      );
      if (reaction || audio.paused) pose.blink = 0;
      if (audio.paused || !motion) {
        open = pose.mood === "wow" ? 0.64 : pose.mood === "laugh" ? 0.78 : 0;
      }
      update(pose, open, round, stage);
      const target = routine === "portrait" ? 1 : 0;
      focus +=
        (target - focus) *
        (motion && !audio.paused ? 1 - Math.exp(-dt * 8) : 1);
      const aspect = host.clientWidth / host.clientHeight;
      const size = Math.max(5.3 - 2.52 * focus, (3.75 - 1.6 * focus) / aspect);
      const y = 2.34 + 1.36 * focus;
      camera.position.set(0, y + 1.3 - focus, 10);
      camera.lookAt(0, y, 0);
      camera.top = size / 2;
      camera.bottom = -size / 2;
      camera.right = (size * aspect) / 2;
      camera.left = -camera.right;
      camera.updateProjectionMatrix();
      renderer.render(scene, camera);
    },
    {
      minInterval: 30,
      sample: resolutionGovernor(ratio, (v) => {
        ratio = v;
        resize();
        dirty = true;
      }),
    },
  );
  const observer = new ResizeObserver(() => {
    resize();
    loop.sync();
    dirty = true;
  });
  observer.observe(host);
  const pause = () => {
    dirty = true;
  };
  const hide = () => {
    if (document.hidden) audio.pause();
  };
  const lost = () => {
    audio.pause();
    loop.dispose();
    fail();
  };
  document.addEventListener("visibilitychange", hide);
  renderer.domElement.addEventListener("webglcontextlost", lost);
  audio.addEventListener("pause", pause);
  let url = "";
  function load(blob: Blob, isDemo: boolean) {
    audio.pause();
    if (url) URL.revokeObjectURL(url);
    url = URL.createObjectURL(blob);
    audio.src = url;
    demo = isDemo;
    clock = 0;
    dirty = true;
  }
  return {
    load,
    mute(value: boolean) {
      muted = value;
      // Mute downstream of the analyser so the mouth still moves.
      if (gain) gain.gain.value = value ? 0 : 1;
      else audio.muted = value;
    },
    play() {
      if (!demo && !context) {
        context = new AudioContext();
        analyser = context.createAnalyser();
        analyser.fftSize = 1024;
        analyser.smoothingTimeConstant = 0.48;
        gain = context.createGain();
        gain.gain.value = muted ? 0 : 1;
        audio.muted = false;
        context
          .createMediaElementSource(audio)
          .connect(analyser)
          .connect(gain)
          .connect(context.destination);
      }
      const resumed = context?.resume();
      return Promise.all([audio.play(), resumed]);
    },
    configure(next: Routine, look: boolean, tempo: number, moving: boolean) {
      routine = next;
      stage = look;
      bpm = tempo;
      motion = moving;
      if (!motion) clock = 0;
      dirty = true;
    },
    react(m: Mood) {
      reaction = m;
      dirty = true;
      // Use the scene clock for the reaction timeout, including after a background pause.
      until = lastTime + 1.6;
    },
    dispose() {
      loop.dispose();
      observer.disconnect();
      document.removeEventListener("visibilitychange", hide);
      renderer.domElement.removeEventListener("webglcontextlost", lost);
      audio.removeEventListener("pause", pause);
      audio.pause();
      audio.removeAttribute("src");
      audio.load();
      if (url) URL.revokeObjectURL(url);
      void context?.close();
      disposeScene(scene);
      renderer.dispose();
      renderer.domElement.remove();
    },
  };
}
