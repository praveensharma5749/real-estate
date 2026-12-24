import { existsSync } from "node:fs";

// .env = your own values (loaded first, so it wins); .env.local = local Supabase settings (scripts/local-env.mjs).
for (const f of [".env", ".env.local"]) if (existsSync(f)) process.loadEnvFile(f);
const env = process.env;
/** A number setting; missing, empty or invalid values use the default (so a typo cannot switch a check off). */
const setting = (v: string | undefined, def: number) => (v && Number.isFinite(Number(v)) && Number(v) >= 0 ? Number(v) : def);

/** CHG-009. `local`: no Meta account; replies are recorded, not sent (WAC-010). */
export interface WhatsAppConfig {
  mode: "live" | "local"; verifyToken: string; appSecret: string; accessToken: string; phoneNumberId: string; graphVersion: string;
  dailyPeople: number;           // NTF-005 Meta's limit of different people per 24 hours
  teamEmail?: string;            // CNV-008 who hears about `agent`
  ourNumber?: string;            // our WhatsApp number, for wa.me links
}
/** Live with all four settings, local with none (off in production); some but not all is a mistake worth stopping for. */
export function whatsappConfig(e: NodeJS.ProcessEnv, production: boolean): WhatsAppConfig | null {
  const need = { verifyToken: "WHATSAPP_VERIFY_TOKEN", appSecret: "WHATSAPP_APP_SECRET", accessToken: "WHATSAPP_ACCESS_TOKEN", phoneNumberId: "WHATSAPP_PHONE_NUMBER_ID" };
  const missing = Object.values(need).filter((k) => !e[k]);
  const rest = { graphVersion: e.WHATSAPP_GRAPH_VERSION || "v25.0", dailyPeople: setting(e.WHATSAPP_DAILY_PEOPLE, 250), teamEmail: e.BOT_TEAM_EMAIL || undefined, ourNumber: e.WHATSAPP_NUMBER?.replace(/\D/g, "") || undefined };
  if (!missing.length) return { mode: "live", verifyToken: e[need.verifyToken]!, appSecret: e[need.appSecret]!, accessToken: e[need.accessToken]!, phoneNumberId: e[need.phoneNumberId]!, ...rest };
  if (missing.length < 4) throw new Error(`WhatsApp is only partly set up. Missing: ${missing.join(", ")}`);
  return production ? null : { mode: "local", verifyToken: "local", appSecret: "local", accessToken: "", phoneNumberId: "local", ...rest };
}

export interface Config {
  production: boolean;
  port: number;
  databaseUrl: string;
  webBaseUrl: string;            // used in password-reset links
  supabaseUrl?: string;
  supabaseServiceKey?: string;
  smtp: { host: string; port: number; secure: boolean; user?: string; pass?: string; from: string };
  geocoderUrl: string;           // LST-018 Nominatim (ADR-0008)
  photoDupMaxDist: number;       // LST-016 fingerprint bits that may differ and still count as the same photo
  photoBlurMin: number;          // LST-017 lowest sharpness accepted
  admin: { username: string; password: string };   // ADM-001 (ADR-0009)
  gemini: { apiKey?: string; model: string };       // LST-020 (ADR-0009)
  whatsapp: WhatsAppConfig | null;                  // CHG-009 (ADR-0010)
}
export const DEFAULT_ADMIN_PASSWORD = "12345678";

export function loadConfig(): Config {
  const production = env.NODE_ENV === "production";
  // [D6] admin / 12345678 is for local development only; production must set its own password.
  const adminPassword = env.ADMIN_PASSWORD || DEFAULT_ADMIN_PASSWORD;
  if (production && adminPassword === DEFAULT_ADMIN_PASSWORD) throw new Error("Set ADMIN_PASSWORD: the default admin password is not allowed in production");
  return {
    production,
    port: Number(env.PORT ?? 4000),
    databaseUrl: env.DATABASE_URL ?? "postgresql://postgres:postgres@127.0.0.1:54322/postgres",
    webBaseUrl: env.WEB_BASE_URL ?? "http://localhost:3000",
    supabaseUrl: env.SUPABASE_URL,
    supabaseServiceKey: env.SUPABASE_SERVICE_ROLE_KEY,
    smtp: {
      // Default: Supabase's local test mailbox (view at http://localhost:54324). Set real SMTP before launch.
      host: env.SMTP_HOST ?? "127.0.0.1",
      port: Number(env.SMTP_PORT ?? 54325),
      secure: env.SMTP_SECURE === "true",
      user: env.SMTP_USER || undefined,
      pass: env.SMTP_PASS || undefined,
      from: env.MAIL_FROM ?? "Real Estate IQ <no-reply@realestateiq.local>",
    },
    // [ASSUMPTION A11] OpenStreetMap's public Nominatim while developing; set our own Nominatim before launch.
    geocoderUrl: env.GEOCODER_URL ?? "https://nominatim.openstreetmap.org",
    // [ASSUMPTION A9] measured in CHG-003: copies differ by ≤ 9 bits, different photos by ≥ 25;
    // sharp photos score ≥ 10, blurred ≤ 1.8.
    photoDupMaxDist: setting(env.PHOTO_DUP_MAX_DIST, 10),
    photoBlurMin: setting(env.PHOTO_BLUR_MIN, 2.5),
    admin: { username: env.ADMIN_USERNAME || "admin", password: adminPassword },
    // [A19] Gemini free tier for now; the model alias follows Google's current Flash model.
    gemini: { apiKey: env.GEMINI_API_KEY || undefined, model: env.GEMINI_MODEL || "gemini-3.5-flash-lite" },
    whatsapp: whatsappConfig(env, production),
  };
}
