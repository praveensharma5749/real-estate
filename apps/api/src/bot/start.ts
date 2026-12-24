import type { FastifyBaseLogger } from "fastify";
import type { Config } from "../config.js";
import type { Sql } from "../db.js";
import type { Mailer } from "../mailer.js";
import { botQueue } from "./queue.js";
import { createBot, type Bot } from "./runner.js";
import { cloudClient, localClient } from "./whatsapp.js";

/** Puts the bot together for the real server. Null when WhatsApp is off (WAC-010). */
export function startBot(config: Config, sql: Sql, mailer: Mailer) {
  const wa = config.whatsapp;
  if (!wa) return null;
  let bot: Bot, queue: ReturnType<typeof botQueue>;
  return {
    create(log: FastifyBaseLogger): Bot {
      queue = botQueue(config.databaseUrl, log);
      const client = wa.mode === "live" ? cloudClient(wa) : localClient((message) => log.info({ message }, "WhatsApp (local, not sent)"));
      return (bot = createBot({ sql, mailer, client, wake: queue.wake, log, webBaseUrl: config.webBaseUrl, dailyPeople: wa.dailyPeople, teamEmail: wa.teamEmail }));
    },
    start: () => queue.start(bot),
  };
}
