// Device-free smoke test for speech boundaries, interrupted playback and dictation.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import ts from "typescript";

const read = path => readFileSync(new URL("../" + path, import.meta.url), "utf8");
const timers = new Map(), storage = new Map();
const audioSession = { type: "auto" };
function load(path, imports = {}) {
  const { outputText } = ts.transpileModule(read(path), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 }
  });
  const result = {};
  new Function("exports", "require", "window", "document", "navigator", "SpeechSynthesisUtterance", outputText)(
    result, key => imports[key], device, device, { audioSession }, class { constructor(text) { this.text = text; } }
  );
  return result;
}
let index, cleanup, line, recording, draft = "Мой план", cancellations = 0;
const slots = [];
const react = {
  useRef: current => slots[index++] ??= { current },
  useState(initial) {
    const key = index++;
    if (!(key in slots)) slots[key] = initial;
    return [slots[key], value => { slots[key] = value; }];
  },
  useEffect(fn) { cleanup ??= fn(); },
  useCallback: fn => fn
};
const device = {
  addEventListener() {}, removeEventListener() {},
  confirm: () => false,
  localStorage: { getItem: key => storage.get(key), setItem: (key, value) => storage.set(key, value) },
  setTimeout(fn, ms) { timers.set(ms, fn); return ms; },
  clearTimeout(id) { timers.delete(id); },
  SpeechRecognition: class {
    start() { recording = this; }
    abort() { this.onend(); }
  },
  speechSynthesis: {
    addEventListener() {}, removeEventListener() {},
    paused: true,
    resume() { this.paused = false; },
    getVoices: () => [],
    speak(value) { line = value; },
    cancel() { cancellations++; }
  }
};
let contexts = 0, notes = 0;
device.AudioContext = class {
  state = "running";
  currentTime = 0;
  constructor() { contexts++; }
  createOscillator() {
    return { frequency: { setValueAtTime() {} }, connect() {}, start() { notes++; }, stop() {} };
  }
  createGain() {
    return { gain: { setValueAtTime() {}, exponentialRampToValueAtTime() {} }, connect() {} };
  }
};
const sound = load("lib/ui/sound.ts");
const speech = load("lib/localSpeech.ts", { "./ui/sound": sound });
const mod = load("components/useNovaVoice.ts", { react, "@/lib/localSpeech": speech });
const render = () => {
  index = 0;
  return mod.useNovaVoice(true, "ru", update => { draft = update(draft); });
};
render();
assert.equal(render().canSpeak, false);
device.speechSynthesis.getVoices = () => [
  { lang: "ru", localService: false, voiceURI: "cloud" },
  { lang: "ru-RU", localService: true, voiceURI: "first" },
  { lang: "ru-RU", localService: true, voiceURI: "selected" }
];
speech.rememberVoice("ru", "selected");
timers.get(400)();
render().speak("Привет");
assert.equal(line.voice.voiceURI, "selected");
assert.equal(line.volume, 1);
assert.equal(contexts, 0, "speech must not also start Web Audio");
assert.equal(audioSession.type, "playback");
assert.equal(device.speechSynthesis.paused, false);
const lateStart = line.onstart;
assert.equal(line.voice.localService, true);
assert.equal(render().mode, "waiting");
line.onstart();
assert.equal(render().mode, "speaking");
render().stop();
assert.equal(cancellations, 1);
lateStart();
assert.equal(render().mode, "idle");
render().speak("Проверка");
timers.get(4500)();
assert.equal(render().mode, "error");
assert.equal(cancellations, 2);
speech.rememberVoice("ru", "cloud");
assert.equal(speech.localVoice("ru").voiceURI, "first");
render().dictate("notice");
assert.equal(recording, undefined);
device.confirm = () => true;
render().dictate("notice");
assert.equal(render().mode, "listening");
recording.onresult({ results: [[{ transcript: "на завтра" }]] });
assert.equal(draft, "Мой план на завтра");
render().dictate("notice");
cleanup();
recording.onresult({ results: [[{ transcript: "поздний ответ" }]] });
assert.equal(draft, "Мой план на завтра");
assert.equal(render().mode, "idle");
const previousLine = line;
storage.set("open-abundance:sounds-enabled", "false");
sound.playUiSound("reward");
assert.equal(notes, 0);
sound.testTrailSound();
assert.equal(notes, 5);
assert.equal(line, previousLine, "tone must not trigger speech");
console.log("Nova voice smoke test passed");

// Real recording files, simulated iOS media clock. No microphone or network.
{
  const { existsSync } = await import("node:fs");
  const { DEFAULT_CHARACTER, parseCharacterChoice } = load("lib/novaCharacters.ts");
  const { alinaGreetings, englishGreetings, englishHelpers } = load("lib/secretary.ts");
  assert.equal(DEFAULT_CHARACTER.key, "alina");
  for (const key of ["nova", "mark", "alina"]) assert.equal(parseCharacterChoice({ key }).key, key);
  let media;
  const clips = new Set();
  const original = globalThis.Audio;
  globalThis.Audio = class {
    constructor(url) {
      media = this;
      assert.ok(existsSync("public" + url), url);
      clips.add(url);
      this.currentTime = 0;
    }
    play() { this.paused = false; return Promise.resolve(); }
    pause() { this.paused = true; }
  };
  try {
    const { playAlinaClip } = load("lib/alinaVoice.ts", { "./ui/sound": sound });
    const reactions = ["hello1","hello2","hello3","tease1","tease2","tease3"];
    for (const name of reactions.flatMap(key => [key, "en-" + key])) {
      const results = [];
      const clip = playAlinaClip(name, failed => results.push(failed));
      let peak = 0;
      for (let i = 0; i < 60; i++) {
        media.currentTime = i / 20;
        peak = Math.max(peak, clip.mouth());
      }
      assert.ok(peak > .5 && peak <= 1);
      const late = media.onended;
      clip.stop();
      late();
      assert.equal(media.paused, true);
      assert.equal(clip.mouth(), 0);
      assert.deepEqual(results, []);
    }
    for (const greeting of [...Object.values(alinaGreetings), ...Object.values(englishGreetings), ...englishHelpers]) {
      const results = [];
      playAlinaClip(greeting.clip, failed => results.push(failed));
      media.onended();
      assert.deepEqual(results, [false]);
    }
    assert.equal(clips.size, 21);
  } finally { globalThis.Audio = original; }
  console.log("Alina default, explicit choices, clip files, playback clock and interruption verified");
}
