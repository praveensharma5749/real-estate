// Stop hook: if source files changed after the last full check run,
// ask Claude to run the code-quality and test-all skills before stopping.
// The test-all skill touches .claude/.checks-ran when everything passes.
import { execSync } from "node:child_process";
import { statSync, existsSync, readFileSync } from "node:fs";
import { join } from "node:path";

const input = JSON.parse(readFileSync(0, "utf8") || "{}");
if (input.stop_hook_active) process.exit(0); // already blocked once: never loop

const root = process.env.CLAUDE_PROJECT_DIR || process.cwd();
const marker = join(root, ".claude", ".checks-ran");
const since = existsSync(marker) ? statSync(marker).mtimeMs : 0;
const WATCHED = /^(apps|packages|supabase|e2e|scripts)\//;

const lines = execSync("git status --porcelain -uall", { cwd: root, encoding: "utf8" })
  .split("\n").filter(Boolean);
const changed = lines
  .map((l) => l.slice(3).split(" -> ").pop().replace(/^"|"$/g, ""))
  .filter((p) => WATCHED.test(p))
  .filter((p) => {
    const f = join(root, p);
    return existsSync(f) ? statSync(f).mtimeMs > since : true; // deletions count
  });

if (changed.length === 0) process.exit(0);
console.log(JSON.stringify({
  decision: "block",
  reason:
    `Code changed since the last check run (${changed.length} file(s), e.g. ${changed.slice(0, 3).join(", ")}). ` +
    "Run the code-quality skill, then the test-all skill, and report the results before stopping.",
}));
