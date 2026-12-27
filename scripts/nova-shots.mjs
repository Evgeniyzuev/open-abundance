#!/usr/bin/env node
/**
 * Nova shots: many frames of the 3D Nova's face and movement, for checking a model or a change by eye.
 *
 *   node scripts/nova-shots.mjs [--base http://localhost:3456] [--out /tmp/nova-shots]
 *        [--models /models/nova.vrm,/models/other.vrm] [--routines robot,popping,locking,house]
 *        [--seconds 4] [--start 0] [--fps 24] [--size 540x720]
 *
 * Opens /nova-studio?shots=1 (no account needed; it is the same lib/nova3d.ts scene as the chat), pauses the live
 * loop and draws each frame itself, so the timing is exact even where WebGL is slow (headless swiftshader).
 * For every model it writes:
 *   faces.png         face close-ups: calm, smile, laugh, wow, sad, think
 *   speech.png/.mp4   2 s of talking, face close-up
 *   <routine>.png/.mp4  a dance, whole body (8 frames on the sheet, every frame in the video)
 * and with two or more models: compare-faces.png, compare-<routine>.mp4 (side by side).
 * Videos need ffmpeg on PATH; without it only the sheets are written.
 * NOVA_SHOTS_CHROMIUM=/path/to/chromium uses that browser instead of Playwright's own download.
 */
import { chromium } from "@playwright/test";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const args = Object.fromEntries(process.argv.slice(2).reduce((acc, a, i, all) => {
  if (a.startsWith("--")) acc.push([a.slice(2), all[i + 1]?.startsWith("--") || all[i + 1] === undefined ? "1" : all[i + 1]]);
  return acc;
}, []));
const base = args.base ?? "http://localhost:3456";
const out = path.resolve(args.out ?? "/tmp/nova-shots");
const models = (args.models ?? "/models/nova.vrm").split(",");
const routines = (args.routines ?? "robot,popping,locking,house").split(",").filter(Boolean);
const seconds = Number(args.seconds ?? 4);
// Dance clock start in seconds (e.g. just before a recorded dance loops, to check the seam).
const start = Number(args.start ?? 0);
const fps = Number(args.fps ?? 24);
const sub = Math.max(1, Math.ceil(60 / fps));
const [width, height] = (args.size ?? "540x720").split("x").map(Number);
const EMOTIONS = ["calm", "smile", "laugh", "wow", "sad", "think"];
const hasFfmpeg = spawnSync("ffmpeg", ["-version"]).status === 0;
fs.mkdirSync(out, { recursive: true });

const browser = await chromium.launch({
  executablePath: process.env.NOVA_SHOTS_CHROMIUM || undefined,
  args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"],
});

/** Saves a data URL to a file. */
const save = (file, url) => fs.writeFileSync(file, Buffer.from(url.split(",")[1], "base64"));

/** Lays images out on a sheet in the page itself (no image library needed), with captions. */
async function sheet(page, file, frames, cols, labels = []) {
  const url = await page.evaluate(async ({ frames, cols, labels }) => {
    const imgs = await Promise.all(frames.map((src) => new Promise((ok) => { const i = new Image(); i.onload = () => ok(i); i.src = src; })));
    const w = imgs[0].width, h = imgs[0].height, rows = Math.ceil(imgs.length / cols);
    const c = document.createElement("canvas");
    c.width = w * cols; c.height = h * rows;
    const g = c.getContext("2d");
    g.fillStyle = "#f3eefb"; g.fillRect(0, 0, c.width, c.height);
    imgs.forEach((img, k) => {
      const x = (k % cols) * w, y = Math.floor(k / cols) * h;
      g.drawImage(img, x, y);
      if (labels[k]) {
        g.font = `${Math.round(h / 22)}px sans-serif`;
        g.fillStyle = "rgba(0,0,0,.55)"; g.fillRect(x, y, g.measureText(labels[k]).width + 16, h / 22 + 14);
        g.fillStyle = "#fff"; g.fillText(labels[k], x + 8, y + h / 22 + 4);
      }
    });
    return c.toDataURL("image/png");
  }, { frames, cols, labels });
  save(file, url);
}

function video(dir, pattern, file) {
  if (!hasFfmpeg) return;
  spawnSync("ffmpeg", ["-v", "error", "-y", "-framerate", String(fps), "-i", path.join(dir, pattern),
    "-c:v", "libx264", "-pix_fmt", "yuv420p", "-crf", "20", file], { stdio: "inherit" });
}

const results = [];
for (const model of models) {
  const name = path.basename(model, ".vrm");
  const dir = path.join(out, name);
  fs.mkdirSync(dir, { recursive: true });
  const page = await browser.newPage({ viewport: { width: 420, height: 860 } });
  page.on("pageerror", (e) => console.error(name, "pageerror", e.message));
  await page.goto(`${base}/nova-studio?shots=1&model=${encodeURIComponent(model)}`, { timeout: 180000 });
  await page.waitForFunction(() => globalThis.__novaScene?.shots, null, { timeout: 180000 });
  const loaded = await page.evaluate(() => globalThis.__novaScene.shots.model);
  if (loaded !== model) console.warn(`${name}: asked for ${model}, page loaded ${loaded}`);
  await page.evaluate(({ width, height }) => { const s = globalThis.__novaScene; s.shots.pause(); s.shots.resize({ width, height }); s.shots.background(0xeee8f6); }, { width, height });

  // Face close-ups: let each emotion settle for 1.5 s of scene time, then take the frame.
  const faces = [];
  let t = 10;
  for (const emotion of EMOTIONS) {
    faces.push(await page.evaluate(({ emotion, t }) => {
      const s = globalThis.__novaScene;
      s.perform(null); s.set({ emotion, talking: false }); s.shots.camera("face");
      let url = "";
      for (let k = 0; k <= 45; k++) url = s.shots.frame(t + k / 30, 1 / 30, "image/jpeg", 0.92);
      return url;
    }, { emotion, t }));
    t += 2;
  }
  await sheet(page, path.join(dir, "faces.png"), faces, 3, EMOTIONS);

  // Talking: 2 s at the video frame rate.
  const speech = path.join(dir, "speech");
  fs.mkdirSync(speech, { recursive: true });
  const talk = [];
  for (let k = 0; k < 2 * fps; k++) {
    const url = await page.evaluate(({ t, dt, first }) => {
      const s = globalThis.__novaScene;
      if (first) { s.perform(null); s.set({ emotion: "smile", talking: true }); s.shots.camera("face"); }
      return s.shots.frame(t, dt, "image/jpeg", 0.9);
    }, { t: t + k / fps, dt: 1 / fps, first: k === 0 });
    save(path.join(speech, `${String(k).padStart(4, "0")}.jpg`), url);
    if (k % 6 === 0) talk.push(url);
  }
  t += 3;
  await sheet(page, path.join(dir, "speech.png"), talk, 4);
  video(speech, "%04d.jpg", path.join(dir, "speech.mp4"));

  // Dances: whole body, beat clock at the demo track's tempo for the routine (a recorded dance's own, else 120).
  for (const routine of routines) {
    // Recorded dances load on first use; draw once, then give the fetch a moment.
    await page.evaluate(({ routine, t }) => {
      const s = globalThis.__novaScene;
      s.set({ emotion: "calm", talking: false }); s.shots.camera("full");
      s.perform({ beat: 0, dancing: true, routine, open: 0, round: 0 });
      s.shots.frame(t, 1 / 30);
    }, { routine, t });
    await page.waitForTimeout(1500);
    const frames = path.join(dir, routine);
    fs.mkdirSync(frames, { recursive: true });
    const strip = [];
    const total = Math.round(seconds * fps);
    for (let k = 0; k < total; k++) {
      // Physics (hair, cloth springs) steps at about 60 Hz like on a phone, frames are drawn at --fps.
      const url = await page.evaluate(({ routine, k, fps, t, sub, start }) => {
        const s = globalThis.__novaScene;
        const bpm = s.shots.tempo?.(routine) ?? 120;
        for (let j = 1; j <= sub; j++) {
          const kk = Math.max(0, k - 1 + j / sub);
          s.perform({ beat: (start + kk / fps) * bpm / 60, bpm, dancing: true, routine, open: 0, round: 0 });
          if (j < sub) s.shots.step(t + kk / fps, 1 / (fps * sub));
        }
        return s.shots.frame(t + k / fps, 1 / (fps * sub), "image/jpeg", 0.9);
      }, { routine, k, fps, t, sub, start });
      save(path.join(frames, `${String(k).padStart(4, "0")}.jpg`), url);
      if (k % Math.max(1, Math.floor(total / 8)) === 0 && strip.length < 8) strip.push(url);
    }
    t += seconds + 1;
    await sheet(page, path.join(dir, `${routine}.png`), strip, 4);
    video(frames, "%04d.jpg", path.join(dir, `${routine}.mp4`));
  }
  results.push({ name, dir, faces, page });
  console.log(`${name}: ${dir}`);
}

if (results.length > 1) {
  const page = results[0].page;
  const frames = results.flatMap((r) => r.faces);
  const labels = results.flatMap((r) => EMOTIONS.map((e, i) => (i === 0 ? `${r.name} · ${e}` : e)));
  await sheet(page, path.join(out, "compare-faces.png"), frames, EMOTIONS.length, labels);
  if (hasFfmpeg) for (const routine of routines) {
    const inputs = results.flatMap((r) => ["-i", path.join(r.dir, `${routine}.mp4`)]);
    spawnSync("ffmpeg", ["-v", "error", "-y", ...inputs, "-filter_complex", `hstack=inputs=${results.length}`,
      "-c:v", "libx264", "-pix_fmt", "yuv420p", "-crf", "20", path.join(out, `compare-${routine}.mp4`)], { stdio: "inherit" });
  }
}
await browser.close();
console.log(`done: ${out}`);
