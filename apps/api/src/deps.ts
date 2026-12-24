import type { Config } from "./config.js";
import type { Sql } from "./db.js";
import type { FileStore } from "./storage.js";
import type { Mailer } from "./mailer.js";
import type { Geocoder } from "./geocode.js";
import type { AiChecker } from "./ai.js";

export interface Deps { config: Config; sql: Sql; store: FileStore; mailer: Mailer; geocoder: Geocoder;
  /** LST-020: null when no Gemini key is set (every item is then "AI check could not run"). */
  aiChecker: AiChecker | null }

import type { Bot } from "./bot/runner.js";
import type { Checks } from "./checks.js";
/** Deps plus the background check runner the app creates (ADR-0009), and WhatsApp notices when the bot is on. */
export type AppDeps = Deps & { checks: Checks; notifyUser?: Bot["notifyUser"] };
