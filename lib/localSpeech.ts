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

type KeepAliveNavigator = Navigator & { maxTouchPoints?: number; platform?: string; userAgent?: string };

function appleTouchDevice() {
  const nav = navigator as KeepAliveNavigator;
  const agent = nav.userAgent ?? "";
  return /iP(hone|ad|od)/.test(agent) || (nav.platform === "MacIntel" && (nav.maxTouchPoints ?? 0) > 1);
}

// 0.5 s of 8 kHz 8-bit mono silence as a WAV data URI, built once in code (no file to load).
function silentWav() {
  const samples = 4000, bytes = new Uint8Array(44 + samples);
  const view = new DataView(bytes.buffer);
  const text = (at: number, value: string) => [...value].forEach((c, i) => bytes[at + i] = c.charCodeAt(0));
  text(0, "RIFF"); view.setUint32(4, 36 + samples, true); text(8, "WAVEfmt ");
  view.setUint32(16, 16, true); view.setUint16(20, 1, true); view.setUint16(22, 1, true);
  view.setUint32(24, 8000, true); view.setUint32(28, 8000, true); view.setUint16(32, 1, true);
  view.setUint16(34, 8, true); text(36, "data"); view.setUint32(40, samples, true);
  bytes.fill(128, 44);
  let binary = "";
  bytes.forEach(b => binary += String.fromCharCode(b));
  return "data:audio/wav;base64," + window.btoa(binary);
}

let keepAlive: HTMLAudioElement | null = null;

/**
 * iOS routes Web Speech through a channel that obeys the Silent Mode switch even when
 * navigator.audioSession is "playback". A silent looping media element started in the same tap
 * moves the page into media playback, so the voice is heard like a video would be.
 */
function startKeepAlive() {
  if (!appleTouchDevice()) return;
  try {
    const AudioElement = (window as typeof window & { Audio?: typeof Audio }).Audio;
    if (!AudioElement) return;
    keepAlive ??= Object.assign(new AudioElement(silentWav()), { loop: true, preload: "auto" });
    keepAlive.setAttribute("playsinline", "");
    void keepAlive.play()?.catch(() => undefined);
  } catch {
    // Speech still tries to play; it then follows the silent switch.
  }
}

function stopKeepAlive() {
  try { keepAlive?.pause(); } catch { /* already stopped */ }
}

/** No await before speak. The tap must still count as user activation in WebKit. */
export function playLocalSpeech(text: string, language: string, uri: string,
  started: () => void, finished: (failed: boolean) => void) {
  // Keep the tap exclusive to speech. No competing Web Audio buffer on iOS.
  enablePlaybackAudioSession();
  startKeepAlive();
  const synth = window.speechSynthesis;
  const voice = localVoice(language, uri);
  if (!synth || !voice) {
    stopKeepAlive();
    throw new Error("local_voice_unavailable");
  }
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
    stopKeepAlive();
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
