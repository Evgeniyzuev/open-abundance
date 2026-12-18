// Small, Git-backed handoffs. Never import these records into member-facing prompts.
import {
  readFileSync,
  readdirSync,
  writeFileSync,
  mkdirSync,
  renameSync,
  unlinkSync,
  statSync,
} from "node:fs";
import { resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { randomUUID } from "node:crypto";

const dir = "docs/working-memory";
const states = ["active", "blocked", "handoff", "done"];
const fields = ["owner", "state", "finding", "next", "evidence"];
const keys = [...fields, "id", "revision", "updated"];
const check = (ok, message) => {
  if (!ok) throw new Error(message);
};

function validate(record, id) {
  check(
    Object.keys(record).length === keys.length &&
      keys.every((k) => Object.hasOwn(record, k)),
    "Unexpected memory fields",
  );
  check(
    /^[A-Z][A-Z0-9-]{1,48}$/.test(id) && record.id === id,
    "Invalid task ID",
  );
  check(states.includes(record.state), "Invalid state");
  check(
    Number.isSafeInteger(record.revision) && record.revision > 0,
    "Invalid revision",
  );
  check(
    new Date(record.updated).toISOString() === record.updated,
    "Invalid timestamp",
  );
  for (const k of fields) {
    const value = record[k];
    check(
      typeof value === "string" &&
        value.trim() &&
        value.length <= (k === "owner" ? 40 : 240),
      "Invalid " + k,
    );
    check(
      !/[\x00-\x1f@]|https?:|bearer |secret(?![a-z])|token=|password|sk-[\w-]{15,}/i.test(
        value,
      ),
      "Unsafe text in " + k,
    );
  }
  const path = resolve(record.evidence);
  check(
    /^(docs|lib|app|scripts|components)\/[\w./-]+$/.test(record.evidence) &&
      !record.evidence.includes("..") &&
      path.startsWith(resolve(".") + sep) &&
      statSync(path).isFile(),
    "Invalid evidence",
  );
  return record;
}

export function records() {
  let files;
  try {
    files = readdirSync(dir);
  } catch (e) {
    if (e.code === "ENOENT") return [];
    throw e;
  }
  return files
    .filter((f) => f.endsWith(".json"))
    .map((file) =>
      validate(
        JSON.parse(readFileSync(dir + "/" + file, "utf8")),
        file.slice(0, -5),
      ),
    )
    .sort(
      (a, b) => b.updated.localeCompare(a.updated) || a.id.localeCompare(b.id),
    );
}

function save(id, expected, input) {
  const tracker = readFileSync("docs/MASTER_KANBAN.md", "utf8").split(/\r?\n/);
  check(
    tracker.filter(
      (line) =>
        line.startsWith("| ") &&
        line.split("|")[1].trim().split(/[\s/]/)[0] === id,
    ).length === 1,
    "Expected one tracker row",
  );
  check(
    /^(0|[1-9]\d*)$/.test(expected),
    "Supply the expected revision, 0 for new tasks",
  );
  check(
    Object.keys(input).every((k) => fields.includes(k)),
    "Unknown handoff field",
  );
  const record = validate(
    {
      id,
      revision: Number(expected) + 1,
      updated: new Date().toISOString(),
      ...input,
    },
    id,
  );
  mkdirSync(dir, { recursive: true });
  const file = dir + "/" + id + ".json";
  const lock = file + ".lock";
  const tmp = file + "." + randomUUID() + ".tmp";
  writeFileSync(lock, String(process.pid), { flag: "wx" });
  try {
    const previous = records().find((row) => row.id === id);
    check(
      (previous?.revision ?? 0) === Number(expected),
      "Stale revision. Read the current handoff first",
    );
    check(
      previous?.state !== "active" || previous.owner === record.owner,
      "Active task belongs to another agent",
    );
    writeFileSync(tmp, JSON.stringify(record, null, 2) + "\n", { flag: "wx" });
    renameSync(tmp, file);
  } finally {
    unlinkSync(lock);
  }
  return record;
}

if (
  process.argv[1] &&
  resolve(process.argv[1]) === fileURLToPath(import.meta.url)
) {
  const [action = "list", id, rev, ...extra] = process.argv.slice(2);
  check(
    !extra.length &&
      ((action === "list" && !id && !rev) || (action === "save" && id && rev)),
    "Usage: project-memory.mjs list | save TASK-ID EXPECTED_REV < handoff.json",
  );
  console.log(
    JSON.stringify(
      action === "list"
        ? records()
        : save(id, rev, JSON.parse(readFileSync(0, "utf8"))),
      null,
      2,
    ),
  );
}
