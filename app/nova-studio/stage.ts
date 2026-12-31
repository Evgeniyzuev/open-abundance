import {
  syllable,
  voiceShape,
  type Mood,
  type Routine,
} from "@/lib/world/performance";
import {
  canRunNova3D,
  loadNova3D,
  type Nova3DRoom,
  type Nova3DScene,
} from "@/lib/nova3d";

/**
 * Nova Studio stage on the same 3D Nova (VRM) as the chat. The music drives the beat clock and the mouth:
 * the demo track has a written syllable score, a person's own track is read from voice-band energy.
 */
export function studio(
  host: HTMLElement,
  audio: HTMLAudioElement,
  fail: () => void,
) {
  let scene: Nova3DScene | undefined;
  let detach: (() => void) | undefined, unlost: (() => void) | undefined;
  let disposed = false;
  let context: AudioContext | undefined, analyser: AnalyserNode | undefined;
  let gain: GainNode | undefined;
  let muted = false;
  const bins = new Uint8Array(512);
  let routine: Routine = "portrait",
    reaction: Mood | undefined,
    until = 0;
  let place: Nova3DRoom | null = null;
  let bpm = 120,
    demo = true,
    motion = !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  let open = 0,
    round = 0,
    frame = 0,
    last = performance.now();
  // The beat keeps counting when the track loops, so a dance longer than the 16-beat demo plays on instead of
  // jumping back to its start.
  let looped = 0,
    previous = 0;

  if (!canRunNova3D()) queueMicrotask(fail);
  else
    loadNova3D()
      .then((loaded) => {
        if (disposed) return;
        scene = loaded;
        detach = loaded.attach(host, "studio");
        unlost = loaded.onLost(fail);
        void loaded.room(place);
        drive();
      })
      .catch(() => {
        if (!disposed) fail();
      });

  function drive() {
    frame = 0;
    if (!scene || disposed) return;
    const now = performance.now();
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    if (reaction && now >= until) reaction = undefined;
    const playing = !audio.paused;
    const time = audio.currentTime;
    if (time + 1 < previous && audio.duration) looped += audio.duration;
    previous = time;
    const beat = ((looped + time) * bpm) / 60;
    let shape = { open: 0, round: 0 };
    if (playing) {
      if (demo) { if (routine !== "hearts") shape = syllable(beat); }
      else if (analyser && context) {
        analyser.getByteFrequencyData(bins);
        shape = voiceShape(bins, context.sampleRate / analyser.fftSize);
      }
    } else if (reaction === "wow") shape = { open: 0.6, round: 0.7 };
    else if (reaction === "laugh") shape = { open: 0.7, round: 0 };
    const ease = demo || !playing ? 1 : 1 - Math.exp(-dt * 23);
    open += (shape.open - open) * ease;
    round += (shape.round - round) * ease;
    scene.perform({
      beat,
      bpm,
      dancing: playing && motion && routine !== "portrait",
      routine,
      open: motion || !playing ? open : 0,
      round,
      mood: reaction,
    });
    if (playing || reaction) frame = requestAnimationFrame(drive);
  }
  const kick = () => {
    if (!frame) {
      last = performance.now();
      frame = requestAnimationFrame(drive);
    }
  };
  const hide = () => {
    if (document.hidden) audio.pause();
  };
  document.addEventListener("visibilitychange", hide);
  audio.addEventListener("play", kick);
  audio.addEventListener("pause", kick);

  let url = "";
  function load(blob: Blob | string, isDemo: boolean) {
    audio.pause();
    if (url) URL.revokeObjectURL(url);
    url = typeof blob === "string" ? "" : URL.createObjectURL(blob);
    audio.src = typeof blob === "string" ? blob : url;
    demo = isDemo;
    looped = previous = 0;
    kick();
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
    configure(
      next: Routine,
      room: Nova3DRoom | null,
      tempo: number,
      moving: boolean,
    ) {
      routine = next;
      if (room !== place) {
        place = room;
        void scene?.room(room);
      }
      bpm = tempo;
      motion = moving;
      kick();
    },
    react(m: Mood) {
      reaction = m;
      until = performance.now() + 1600;
      kick();
    },
    dispose() {
      disposed = true;
      if (frame) cancelAnimationFrame(frame);
      scene?.perform(null);
      void scene?.room(null);
      detach?.();
      unlost?.();
      document.removeEventListener("visibilitychange", hide);
      audio.removeEventListener("play", kick);
      audio.removeEventListener("pause", kick);
      audio.pause();
      audio.removeAttribute("src");
      audio.load();
      if (url) URL.revokeObjectURL(url);
      void context?.close();
    },
  };
}
