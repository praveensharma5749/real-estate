import { loadConfig } from "./config.js";
import { makeDb } from "./db.js";
import { supabaseStore } from "./storage.js";
import { smtpMailer } from "./mailer.js";
import { buildApp } from "./app.js";
import { nominatimGeocoder } from "./geocode.js";
import { geminiChecker } from "./ai.js";
import { startBot } from "./bot/start.js";

const config = loadConfig();
if (!config.supabaseUrl || !config.supabaseServiceKey) {
  console.error("Supabase settings missing. Run: pnpm env:local (from the repo root)");
  process.exit(1);
}
const sql = makeDb(config.databaseUrl);
const store = await supabaseStore(config.supabaseUrl, config.supabaseServiceKey);
const mailer = smtpMailer(config);
const bot = startBot(config, sql, mailer);
const app = await buildApp({ config, sql, store, mailer, geocoder: nominatimGeocoder(config.geocoderUrl),
  aiChecker: config.gemini.apiKey ? geminiChecker(config.gemini.apiKey, config.gemini.model) : null }, { logger: true, bot: bot?.create });
await app.listen({ port: config.port, host: "0.0.0.0" });
console.log(`API on http://localhost:${config.port}`);
if (!config.gemini.apiKey) console.log("AI check: GEMINI_API_KEY not set — every photo and video is marked 'AI check could not run' (LST-020)");
await app.checks.resume();
await bot?.start();
console.log(bot ? `WhatsApp bot: ${config.whatsapp!.mode}` + (config.whatsapp!.mode === "local" ? " (nothing is sent; talk to it with: pnpm bot:chat)" : "") : "WhatsApp bot: off (not set up)");
console.log(`Email: SMTP ${config.smtp.host}:${config.smtp.port}` + (config.smtp.port === 54325 ? " (local test mailbox: http://localhost:54324)" : ""));
