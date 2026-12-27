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
  let seed = 42;
  for (let i = 0; i < samples; i++) {
    const beat = (i * 2) / (rate * slow),
      b = beat % 1,
      note = syllable(beat);
    const bass = 65.41 * 2 ** ([0, -3, 5, -5][Math.floor(beat / 4)] / 12);
    const p = (tau * bass * (beat % 2) * slow) / 2;
    seed = (Math.imul(1664525, seed) + 1013904223) | 0;
    const noise = seed / 2147483648;
    let v =
      0.38 *
      Math.sin(165 * b * slow + 9 * (1 - Math.exp(-27 * b * slow))) *
      Math.exp(-8 * b * slow);
    v +=
      noise *
      (0.08 * Math.exp(-52 * (beat % 0.5) * slow) +
        0.16 * (Math.floor(beat) % 2) * Math.exp(-17 * b * slow));
    v += 0.19 * (Math.sin(p) + 0.36 * Math.sin(2 * p)) * Math.sin(Math.PI * b);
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
        (0.15 * Math.sin(phase) + 0.095 * tone(a) + 0.045 * tone(e));
    }
    view.setInt16(44 + 2 * i, Math.tanh(v) * 28700, true);
  }
  return new Blob([bytes], { type: "audio/wav" });
}
