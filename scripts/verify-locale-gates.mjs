// A feature must not disappear because of the person's language (Dec 30 2026: the «Острова» button on Path was
// shown only for Russian, because the island scene had no English texts). Untranslated text falls back to English;
// the button stays.
//
// Fails the build on:
//  1. a language gate in UI code: `locale === "ru" && …`, `locale === "ru" ? … : null`, `if (locale !== "ru") return`;
//  2. Russian text written straight into JSX (text between tags, aria-label/title/placeholder/alt) in components/,
//     outside a translation table.
// A deliberate exception (a link to a page that exists only in Russian, an operator-only screen) carries a marker
// with its reason: `ru-only: <reason>` on the same line or the line above, or `ru-only-file: <reason>` near the top
// of the file for the whole file.
import fs from "node:fs";
import path from "node:path";

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const GATE_DIRS = ["components", "app", "lib"];
const TEXT_DIRS = ["components"];
const EXT = /\.(tsx|jsx|ts|js|mjs)$/;
const JSX_EXT = /\.(tsx|jsx)$/;

const GATES = [
  /\blocale\s*===\s*["']ru["']\s*&&/,
  /\blocale\s*===\s*["']ru["']\s*\?\s*<[^:]*:\s*null\b/,
  /\blocale\s*!==\s*["']ru["']\s*\)\s*return\b/,
  /["']ru["']\s*===\s*locale\s*&&/,
];
const CYR = "[А-Яа-яЁё]";
const TEXT = [
  new RegExp(`>[^<>{}]*${CYR}[^<>{}]*<`),
  new RegExp(`\\b(aria-label|title|placeholder|alt)="[^"]*${CYR}`),
];
const comment = /^\s*(\/\/|\*|\/\*|\{\/\*)/;

function files(dir) {
  const out = [];
  const walk = (d) => {
    for (const entry of fs.readdirSync(d, { withFileTypes: true })) {
      if (entry.name === "node_modules" || entry.name.startsWith(".")) continue;
      const p = path.join(d, entry.name);
      if (entry.isDirectory()) walk(p);
      else if (EXT.test(entry.name)) out.push(p);
    }
  };
  if (fs.existsSync(dir)) walk(dir);
  return out;
}

const problems = [];
const check = (dirs, kind, patterns, onlyJsx) => {
  for (const dir of dirs) {
    for (const file of files(path.join(ROOT, dir))) {
      if (onlyJsx && !JSX_EXT.test(file)) continue;
      const lines = fs.readFileSync(file, "utf8").split("\n");
      if (lines.slice(0, 15).some((l) => /ru-only-file:\s*\S/.test(l))) continue;
      lines.forEach((line, i) => {
        if (comment.test(line)) return;
        if (!patterns.some((re) => re.test(line))) return;
        if (/ru-only:\s*\S/.test(line) || /ru-only:\s*\S/.test(lines[i - 1] ?? "")) return;
        problems.push(`${path.relative(ROOT, file)}:${i + 1}  ${kind}: ${line.trim().slice(0, 140)}`);
      });
    }
  }
};

check(GATE_DIRS, "language gate", GATES, false);
check(TEXT_DIRS, "Russian text in JSX", TEXT, true);

if (problems.length) {
  console.error(`Locale gates: ${problems.length} problem(s). A feature must be visible in every language; missing`);
  console.error(`translations fall back to English. For a deliberate exception add "ru-only: <reason>".\n`);
  for (const p of problems) console.error("  " + p);
  process.exit(1);
}
console.log("Locale gates OK");
