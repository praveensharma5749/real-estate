// Writes apps/api/.env.local with the local Supabase settings (local-only keys).
// Your own values (real SMTP, production URLs) go in apps/api/.env, which this never touches.
import { execSync } from "node:child_process";
import { writeFileSync } from "node:fs";
const out = execSync("pnpm exec supabase status -o json --agent no", { encoding: "utf8" });
const s = JSON.parse(out.slice(out.indexOf("{")));
writeFileSync("apps/api/.env.local", [
  `DATABASE_URL=${s.DB_URL}`,
  `SUPABASE_URL=${s.API_URL}`,
  `SUPABASE_SERVICE_ROLE_KEY=${s.SERVICE_ROLE_KEY}`,
  "# Local test mailbox (Mailpit): every email lands at http://localhost:54324",
  "SMTP_HOST=127.0.0.1",
  "SMTP_PORT=54325",
  "WEB_BASE_URL=http://localhost:3000",
  "",
].join("\n"));
console.log("Wrote apps/api/.env.local");
