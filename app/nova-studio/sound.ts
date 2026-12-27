import { syllable } from "@/lib/world/performance";

// Original four-bar synth-pop loop with a formant lead. Its vowels share the animation score.
// Any tempo: recorded dances get the demo at their dancer's own speed. Pitches and drum decays stay in seconds.
export function demoAudio(bpm = 120) {
  const slow = 120 / bpm,
    rate = 24000,
    samples = Math.round(rate * 8 * slow);
  const bytes = new ArrayBuffer(44 + samples * 2);
  const view = new DataView(bytes);
  const word = (offset: number, s: string) =>
    [...s].forEach((c, i) => view.setUint8(offset + i, c.charCodeAt(0)));
  word(0, "RIFF");
  word(8, "WAVEfmt ");
  word(36, "data");
  for (const [i, n] of [
    [4, bytes.byteLength - 8],
    [16, 16],
    [24, rate],
    [28, rate * 2],
    [40, samples * 2],
  ])
    view.setUint32(i, n, true);
  for (const [i, n] of [
    [20, 1],
    [22, 1],
    [32, 2],
    [34, 16],
  ])
    view.setUint16(i, n, true);
  const tau = 2 * Math.PI;
  // Syncopated 16th-note kick, offbeat bass and short keyboard replies.
  const kicks = [0, 6, 10, 14, 16, 19, 24, 27, 32, 38, 42, 46, 48, 51, 56, 58];
  const untilKick = Array.from({length: 64}, (_, i) => (kicks.find(step => step > i) ?? 64) / 4);
  const roots = [-3, -5, 0, -7];
  const stabs = [2, 7, 11, 18, 22, 29, 34, 39, 43, 50, 54, 59];
  const chords = [[0, 4, 7, 11], [0, 5, 9, 12], [0, 4, 7, 9], [2, 5, 9, 12]];
  let seed = 42, lastNoise = 0, kickAt = 0, stabAt = -2;
  for (let i = 0; i < samples; i++) {
    const beat = (i * 2) / (rate * slow),
      b = beat % 1,
      note = syllable(beat);
    const step = Math.floor(beat * 4);
    const bar = Math.floor(beat / 4);
    const unit = slow / 2;
    if (kicks.includes(step)) kickAt = step / 4;
    if (stabs.includes(step)) stabAt = step / 4;
    const k = (beat - kickAt) * unit, h = (beat % 0.5) * unit;
    seed = (Math.imul(1664525, seed) + 1013904223) | 0;
    const noise = seed / 2147483648;
    const bright = noise - lastNoise;
    lastNoise = noise;
    let v = 0.62 * Math.sin(tau * (52 * k + 1.75 * (1 - Math.exp(-65 * k)))) * Math.exp(-13 * k);
    v += 0.086 * bright * Math.exp(-h * (b < 0.5 ? 115 : 56));
    if (Math.floor(beat) % 2) {
      const t = b * unit;
      v += (noise * 0.19 + bright * 0.09) * Math.exp(-t * 21)
        + 0.13 * Math.sin(tau * 192 * t) * Math.exp(-t * 32);
    }
    const bass = 65.41 * 2 ** (roots[bar] / 12);
    const p = tau * bass * k;
    const envelope = Math.min(1, k * 36, (untilKick[step] - beat) * unit * 160) * Math.exp(-4.5 * k);
    v += 0.42 * envelope * (Math.sin(p) + 0.38 * Math.sin(2 * p) + 0.18 * Math.sin(3 * p));
    const reply = (beat - stabAt) * unit;
    if (reply < 0.35) {
      const attack = Math.min(1, 200 * reply) * Math.exp(-15 * reply);
      for (const pitch of chords[bar]) {
        const phase = tau * 261.63 * 2 ** (pitch / 12) * reply;
        v += 0.072 * attack * Math.sin(phase + 0.6 * Math.sin(phase * 2));
      }
    }
    if (note.open) {
      const f = 261.63 * 2 ** (note.pitch / 12);
      const phase =
        (tau * f * note.t * slow) / 2 + 0.11 * Math.sin(note.t * slow * 16);
      const [a, e] = [
        [800, 1250],
        [380, 2200],
        [430, 840],
      ][note.vowel];
      const tone = (freq: number) =>
        Math.sin(Math.max(1, Math.round(freq / f)) * phase);
      v +=
        note.open *
        (0.15 * Math.sin(phase) + 0.035 * tone(a) + 0.018 * tone(e));
    }
    view.setInt16(44 + 2 * i, Math.tanh(v * 1.3) * Math.min(1, (samples - 1 - i) / 160, i / 32) * 30200, true);
  }
  return new Blob([bytes], { type: "audio/wav" });
}
