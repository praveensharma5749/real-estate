// Requirement coverage: every requirement ID in specs/*/spec.md ("## LST-013 ...") must appear in at least one
// test name under apps/*/test (CLAUDE.md: test names include the requirement ID).
// Usage: node scripts/req-coverage.mjs   → exit code 1 when an ID has no test (UI-only IDs listed in UI_ONLY are allowed).
import { readFileSync, readdirSync, existsSync } from "node:fs";
import { join } from "node:path";

const root = join(import.meta.dirname, "..");
// Rules checked only in the browser (e2e/smoke.mjs) or by reading the page; keep this list short and say why.
const UI_ONLY = {
  "LND-001": "landing page content (smoke test)", "LND-002": "landing page content (smoke test)",
  "ADM-008": "admin layout (smoke test)",
  "LST-001": "wizard steps (smoke test; drafts are LST-002)", "DSH-004": "account message on the dashboard (smoke test; API in AUTH-011)",
};

const ids = new Map();   // id → spec file
for (const cap of readdirSync(join(root, "specs"))) {
  const f = join(root, "specs", cap, "spec.md");
  if (!existsSync(f)) continue;
  // "## LST-001/002 Wizard" names two IDs
  for (const m of readFileSync(f, "utf8").matchAll(/^## ([A-Z]+)-(\d+)((?:\/\d+)*)/gm))
    for (const n of [m[2], ...m[3].split("/").filter(Boolean)]) ids.set(`${m[1]}-${n}`, `specs/${cap}/spec.md`);
}

let names = "";
for (const app of readdirSync(join(root, "apps"))) {
  const dir = join(root, "apps", app, "test");
  if (!existsSync(dir)) continue;
  for (const f of readdirSync(dir).filter((x) => /\.test\.[cm]?[jt]s$/.test(x)))
    for (const m of readFileSync(join(dir, f), "utf8").matchAll(/\b(?:it|test|describe)\(\s*(["'`])(.*?)\1/g)) names += m[2] + "\n";
}

const missing = [...ids].filter(([id]) => !new RegExp(`\\b${id}\\b`).test(names));
const real = missing.filter(([id]) => !UI_ONLY[id]);
console.log(`Requirement IDs in specs: ${ids.size}. With a test: ${ids.size - missing.length}.`);
for (const [id, f] of missing) console.log(`${UI_ONLY[id] ? "  ui-only " : "  MISSING "} ${id}  (${f})${UI_ONLY[id] ? ` — ${UI_ONLY[id]}` : ""}`);
process.exit(real.length ? 1 : 0);
