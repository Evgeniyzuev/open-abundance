import { enablePlaybackAudioSession } from "./ui/sound";

const key = (language: string) => "oa.localVoice." + language;

export function rememberVoice(language: string, uri: string) {
  try { window.localStorage.setItem(key(language), uri); } catch { /* private browsing */ }
}

export function preferredVoice(language: string) {
  try { return window.localStorage.getItem(key(language)) ?? ""; } catch { return ""; }
}

export function watchVoices(refresh: () => void) {
  const synth = window.speechSynthesis;
  refresh();
  // Some standalone WebKit sessions populate the list late without a voiceschanged event.
  const retries = [400, 1800].map(delay => window.setTimeout(refresh, delay));
  synth?.addEventListener("voiceschanged", refresh);
  window.addEventListener("pageshow", refresh);
  window.addEventListener("focus", refresh);
  return () => {
    retries.forEach(id => window.clearTimeout(id));
    synth?.removeEventListener("voiceschanged", refresh);
    window.removeEventListener("pageshow", refresh);
    window.removeEventListener("focus", refresh);
  };
}

export function localVoice(language: string, uri = preferredVoice(language)) {
  const voices = window.speechSynthesis?.getVoices().filter(v =>
    v.localService === true && v.lang.toLowerCase().split(/[-_]/)[0] === language);
  return voices?.find(v => v.voiceURI === uri) ?? voices?.find(v => v.default) ?? voices?.[0];
}

/** No await before speak. The tap must still count as user activation in WebKit. */
export function playLocalSpeech(text: string, language: string, uri: string,
  started: () => void, finished: (failed: boolean) => void) {
  // Keep the tap exclusive to speech. No competing Web Audio buffer on iOS.
  enablePlaybackAudioSession();
  const synth = window.speechSynthesis;
  const voice = localVoice(language, uri);
  if (!synth || !voice) throw new Error("local_voice_unavailable");
  if (synth.paused) synth.resume();
  const line = new SpeechSynthesisUtterance(text);
  line.voice = voice;
  line.lang = voice.lang;
  line.volume = 1;
  let active = true;
  let began = false;
  const timeout = window.setTimeout(() => {
    if (!active || began) return;
    cancel();
    finished(true);
  }, 4500);
  function release() {
    active = false;
    window.clearTimeout(timeout);
    line.onstart = line.onend = line.onerror = null;
  }
  function cancel() {
    if (!active) return;
    release();
    synth.cancel();
  }
  line.onstart = () => {
    if (!active) return;
    began = true;
    window.clearTimeout(timeout);
    started();
  };
  line.onend = () => {
    if (!active) return;
    release();
    finished(!began);
  };
  line.onerror = () => {
    if (!active) return;
    release();
    finished(true);
  };
  try { synth.speak(line); } catch (error) { release(); throw error; }
  // Keep the utterance alive together with the cancel closure until its final callback.
  return cancel;
}
