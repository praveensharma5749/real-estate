import type { FastifyBaseLogger } from "fastify";
import type { Config } from "../config.js";
import type { AppDeps } from "../deps.js";
import { localSms } from "./sms.js";
import { botQueue } from "./queue.js";
import { createBot, type Bot } from "./runner.js";
import { cloudClient, localClient } from "./whatsapp.js";

/** Puts the bot together for the real server. Null when WhatsApp is off (WAC-010). */
export function startBot(config: Config) {
  const wa = config.whatsapp;
  if (!wa) return null;
  let bot: Bot, queue: ReturnType<typeof botQueue>;
  return {
    create(log: FastifyBaseLogger, app: AppDeps): Bot {
      queue = botQueue(config.databaseUrl, log);
      const client = wa.mode === "live" ? cloudClient(wa) : localClient((message) => log.info({ message }, "WhatsApp (local, not sent)"));
      return (bot = createBot({ app, client, wake: queue.wake, log,
        // CAC-003: no SMS service is chosen yet, so chat sign-up is a development feature until one is (ADR-0011)
        sms: config.production ? null : localSms(log), ourNumber: wa.ourNumber,
        webBaseUrl: config.webBaseUrl, dailyPeople: wa.dailyPeople, teamEmail: wa.teamEmail }));
    },
    start: () => queue.start(bot),
  };
}
