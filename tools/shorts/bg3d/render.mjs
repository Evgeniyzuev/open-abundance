// Renders a Three.js background page frame by frame into JPEGs for make_short.py (bg_frames).
// Usage: node render.mjs <page.html> <timeline.json> <out_dir> [--every N] [--scale 0.5]
// The page must define window.setupScene(timeline) and window.renderAt(seconds) -> dataURL.
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = require("playwright")); } catch { ({ chromium } = await import("playwright")); }

const [pageFile, timelineFile, outDir] = process.argv.slice(2);
const every = Number(arg("--every", "1"));
const scale = Number(arg("--scale", "1"));
function arg(name, dflt) { const i = process.argv.indexOf(name); return i > 0 ? process.argv[i + 1] : dflt; }

const repoRoot = path.resolve(path.dirname(new URL(import.meta.url).pathname), "../../..");
const types = { ".html": "text/html", ".js": "text/javascript", ".mjs": "text/javascript", ".json": "application/json" };
const server = http.createServer((req, res) => {
  const p = path.join(repoRoot, decodeURIComponent(new URL(req.url, "http://x").pathname));
  if (!p.startsWith(repoRoot) || !fs.existsSync(p) || fs.statSync(p).isDirectory()) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { "Content-Type": types[path.extname(p)] ?? "application/octet-stream" });
  fs.createReadStream(p).pipe(res);
});
await new Promise((r) => server.listen(0, "127.0.0.1", r));
const port = server.address().port;
const rel = path.relative(repoRoot, path.resolve(pageFile)).split(path.sep).join("/");

const timeline = JSON.parse(fs.readFileSync(timelineFile, "utf8"));
fs.mkdirSync(outDir, { recursive: true });
const browser = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
const page = await browser.newPage({ viewport: { width: 400, height: 700 } });
page.on("console", (m) => { if (m.type() === "error") console.error("page:", m.text()); });
page.on("pageerror", (e) => console.error("pageerror:", e.message));
await page.goto(`http://127.0.0.1:${port}/${rel}`);
await page.waitForFunction(() => typeof window.setupScene === "function");
await page.evaluate(([tl, s]) => window.setupScene(tl, s), [timeline, scale]);
const n = Math.ceil(timeline.total * timeline.fps);
const t0 = Date.now();
for (let f = 0; f < n; f += every) {
  const url = await page.evaluate((t) => window.renderAt(t), f / timeline.fps);
  const buf = Buffer.from(url.split(",")[1], "base64");
  for (let k = 0; k < every && f + k < n; k++) fs.writeFileSync(path.join(outDir, `f${String(f + k).padStart(5, "0")}.jpg`), buf);
  if (f % 30 === 0) console.log(`frame ${f}/${n} ${((Date.now() - t0) / 1000).toFixed(0)}s`);
}
await browser.close();
server.close();
console.log("done", outDir);
