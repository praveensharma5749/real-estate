import type { FastifyBaseLogger } from "fastify";

/** CAC-002: sends one text to a 10-digit Indian mobile. Throws when it could not be handed over. */
export interface SmsSender { send(mobile: string, text: string): Promise<void> }

/** Development: nothing is sent; the code is in the API log (CAC-003). */
export const localSms = (log: FastifyBaseLogger): SmsSender => ({
  async send(mobile, text) { log.info({ to: `••••••${mobile.slice(-4)}`, text }, "SMS (local, not sent)"); },
});
