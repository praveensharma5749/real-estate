import type { FastifyInstance } from "fastify";
import type { WhatsAppConfig } from "../config.js";
import type { Bot } from "../bot/runner.js";
import { readWebhook, safeEqual, sign } from "../bot/whatsapp.js";

/** Meta's webhook (WAC-001..003). Its own scope, because the signature is over the exact bytes of the body. */
export async function whatsappRoutes(app: FastifyInstance, wa: WhatsAppConfig, bot: Bot) {
  app.removeContentTypeParser("application/json");
  app.addContentTypeParser("application/json", { parseAs: "buffer", bodyLimit: 4_000_000 }, (_req, body, done) => done(null, body));

  // logLevel: the address holds the verify token, so this route's requests are not logged (WAC-001)
  app.get("/webhooks/whatsapp", { logLevel: "silent" }, async (req, reply) => {
    const q = req.query as Record<string, unknown>;
    if (q["hub.mode"] !== "subscribe" || !safeEqual(String(q["hub.verify_token"] ?? ""), wa.verifyToken)) return reply.code(403).send();
    return reply.type("text/plain").send(String(q["hub.challenge"] ?? ""));
  });

  app.post("/webhooks/whatsapp", async (req, reply) => {
    const raw = req.body;
    if (!Buffer.isBuffer(raw) || !safeEqual(String(req.headers["x-hub-signature-256"] ?? ""), sign(raw, wa.appSecret))) return reply.code(401).send();
    let body: unknown;
    try { body = JSON.parse(raw.toString("utf8")); } catch { return reply.code(200).send(); }
    await bot.receive(readWebhook(body, wa.phoneNumberId));       // a database error answers 500, so Meta sends it again
    return reply.code(200).send();
  });
}
