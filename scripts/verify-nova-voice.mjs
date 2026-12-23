// Device-free smoke test for speech boundaries, interrupted playback and dictation.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import ts from "typescript";

const read = path => readFileSync(new URL("../" + path, import.meta.url), "utf8");
const { outputText } = ts.transpileModule(read("components/useNovaVoice.ts"), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 }
});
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
  SpeechRecognition: class {
    start() { recording = this; }
    abort() { this.onend(); }
  },
  speechSynthesis: {
    addEventListener() {}, removeEventListener() {},
    getVoices: () => [{ lang: "ru", localService: false }, { lang: "ru-RU", localService: true }],
    speak(value) { line = value; },
    cancel() { cancellations++; }
  }
};
const mod = {};
new Function("exports", "require", "window", "document", "SpeechSynthesisUtterance", outputText)(
  mod, () => react, device, device, class { constructor(text) { this.text = text; } }
);
const render = () => {
  index = 0;
  return mod.useNovaVoice(true, "ru", update => { draft = update(draft); });
};
render();
render().speak("Привет");
assert.equal(line.voice.localService, true);
assert.equal(render().mode, "waiting");
line.onstart();
assert.equal(render().mode, "speaking");
render().stop();
assert.equal(cancellations, 1);
line.onstart();
assert.equal(render().mode, "idle");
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
console.log("Nova voice smoke test passed");
