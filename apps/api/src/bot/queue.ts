import type { FastifyBaseLogger } from "fastify";
import { PgBoss } from "pg-boss";
import type { Bot, Wake } from "./runner.js";

const CONTACT = "bot-contact", STATUS = "bot-status", MINUTE = "bot-minute", NIGHTLY = "bot-nightly";

/** pg-boss wakes the bot (ADR-0010). The bot's own tables decide what is left to do and when to try again. */
export function botQueue(databaseUrl: string, log: FastifyBaseLogger, schema = "pgboss") {
  const boss = new PgBoss({ connectionString: databaseUrl, schema, max: 5 });
  boss.on("error", (err) => log.error({ err }, "job queue"));
  const wake: Wake = {
    async contact(id, delayMs = 0) { await boss.send(CONTACT, { id }, delayMs ? { startAfter: Math.ceil(delayMs / 1000) } : {}); },
    async status(id) { await boss.send(STATUS, { id }); },
  };
  return {
    wake,
    async start(bot: Bot) {
      await boss.start();
      for (const q of [CONTACT, STATUS, MINUTE, NIGHTLY]) await boss.createQueue(q, { retryLimit: 2, retryDelay: 5, retryBackoff: true, deleteAfterSeconds: 24 * 3600 });
      const fast = { pollingIntervalSeconds: 0.5 };
      await boss.work<{ id: number }>(CONTACT, { ...fast, localConcurrency: 4 }, async ([job]) => bot.handleContact(job.data.id));
      await boss.work<{ id: number }>(STATUS, { ...fast, localConcurrency: 2 }, async ([job]) => bot.handleStatus(job.data.id));
      await boss.work(MINUTE, () => bot.minute());
      await boss.work(NIGHTLY, () => bot.nightly());
      await boss.schedule(MINUTE, "* * * * *");
      await boss.schedule(NIGHTLY, "30 3 * * *", null, { tz: "Asia/Kolkata" });
      await bot.minute();                                   // pick up what a restart left behind
    },
    stop: () => boss.stop({ graceful: true, timeout: 5000 }),
  };
}
