import type { FastifyInstance } from "fastify";
import { buildApp } from "../src/app.js";
import { loadConfig, type WhatsAppConfig } from "../src/config.js";
import { makeDb } from "../src/db.js";
import { memoryStore } from "../src/storage.js";
import type { Mail } from "../src/mailer.js";
import type { Flows } from "../src/bot/engine.js";
import { createBot, type Bot } from "../src/bot/runner.js";
import { SendError, sign, type WaClient } from "../src/bot/whatsapp.js";
import { TEST_DB } from "./globalSetup.js";

export const WA: WhatsAppConfig = { mode: "live", verifyToken: "verify-me", appSecret: "app-secret", accessToken: "x", phoneNumberId: "555", graphVersion: "v25.0", dailyPeople: 250, teamEmail: "team@example.com" };
export const TEST_URL = (process.env.TEST_ADMIN_DATABASE_URL ?? "postgresql://postgres:postgres@127.0.0.1:54322/postgres").replace(/\/[^/]+$/, `/${TEST_DB}`);
export const NOON = new Date("2027-01-20T06:30:00Z");      // 12:00 in India
export const MIN = 60_000, HOUR = 60 * MIN;

/** A bot with a fake sender, a clock the test moves, and background work that runs when the test says so. */
export async function setupBot(opts: { flows?: Flows; wa?: Partial<WhatsAppConfig>; sms?: boolean; ai?: boolean } = {}) {
  const config = loadConfig(), store = memoryStore();
  const geo = { at: null as { lat: number; lng: number } | null, around: null as { names: string[]; pin?: string } | null, ai: false, async search() { return geo.at; }, async reverse() { return geo.around; } };
  config.databaseUrl = TEST_URL;
  config.whatsapp = { ...WA, ...opts.wa };
  const sql = makeDb(TEST_URL);
  const mails: Mail[] = [], mail = { fail: false };
  const mailer = { async send(m: Mail) { if (mail.fail) throw new Error("smtp down"); mails.push(m); } };
  const texts: { mobile: string; text: string }[] = [], smsNet = { fail: false };
  const sms = opts.sms ? { async send(mobile: string, text: string) { if (smsNet.fail) throw new Error("sms down"); texts.push({ mobile, text }); } } : null;
  const sent: { to: any; message: any; id: string }[] = [], net: { fail: SendError[] } = { fail: [] };
  const files = new Map<string, Buffer | SendError>();
  let n = 0, clock = NOON.getTime();
  const client: WaClient = { async send(to, message) {
    const f = net.fail.shift(); if (f) throw f;
    const id = `out-${++n}`; sent.push({ to: { phone: to.phone, waUserId: to.waUserId }, message, id }); return id;
  }, async media(id) { const f = files.get(id); if (f instanceof Error) { files.delete(id); throw f; } if (!f) throw new SendError("media 404", false); return f; } };
  let jobs: { at: number; run: () => Promise<void> }[] = [];
  const wake = {
    async contact(id: number, delay = 0) { jobs.push({ at: clock + delay, run: () => bot.handleContact(id) }); },
    async status(id: number) { jobs.push({ at: clock, run: () => bot.handleStatus(id) }); },
  };
  let bot!: Bot;
  const logs: string[] = [];
  const app: FastifyInstance = await buildApp({ config, sql, mailer, store, geocoder: geo, aiChecker: opts.ai ? { async judge() { return geo.ai ? { ai: true, reason: "looks drawn" } : { ai: false, reason: "" }; } } : null }, {
    bot: (_log, deps) => {
      const log: any = Object.fromEntries(["info", "warn", "error"].map((k) => [k, (...a: any[]) => logs.push(JSON.stringify(a, (_k, v) => (v instanceof Error ? v.message : v)))]));
      return (bot = createBot({ app: deps, sms, ourNumber: config.whatsapp!.ourNumber, client, wake, log, webBaseUrl: "https://re.test", dailyPeople: config.whatsapp!.dailyPeople, teamEmail: config.whatsapp!.teamEmail, flows: opts.flows, now: () => new Date(clock) }));
    },
  });
  const run = async () => { for (let i; (i = jobs.findIndex((j) => j.at <= clock)) >= 0;) await jobs.splice(i, 1)[0].run(); };

  const post = (body: unknown, signature?: string) => {
    const payload = typeof body === "string" ? body : JSON.stringify(body);
    return app.inject({ method: "POST", url: "/webhooks/whatsapp", payload, headers: { "content-type": "application/json", "x-hub-signature-256": signature ?? sign(payload, WA.appSecret) } });
  };
  let mid = 0;
  type Who = { phone?: string | null; id?: string | null; name?: string };
  const message = (m: Record<string, unknown>, who: Who = {}) => {
    const phone = who.phone === undefined ? "919812345678" : who.phone, id = who.id === undefined ? `IN.${phone}` : who.id;
    return envelope({
      contacts: [{ profile: { name: who.name ?? "Priya Sharma" }, ...(phone && { wa_id: phone }), ...(id && { user_id: id }) }],
      messages: [{ id: `in-${++mid}`, timestamp: String(Math.floor(clock / 1000)), ...(phone && { from: phone }), ...(id && { from_user_id: id }), ...m }],
    });
  };
  const envelope = (value: object, phoneNumberId = "555") => ({ object: "whatsapp_business_account", entry: [{ id: "1", changes: [{ field: "messages", value: { messaging_product: "whatsapp", metadata: { phone_number_id: phoneNumberId }, ...value } }] }] });

  return {
    app, sql, sent, files, geo, store, texts, smsNet, net, mails, mail, logs, bot, post, message, envelope, run,
    now: () => new Date(clock),
    /** Moves the clock, running delayed work and the every-minute job on the way. */
    async pass(ms: number) { const end = clock + ms; while (clock < end) { clock = Math.min(end, clock + MIN); await run(); await bot.minute(); await run(); } },
    jump(to: Date) { clock = to.getTime(); },
    dropJobs() { jobs = []; },
    /** Sends one message and returns what the bot said back. */
    async say(m: string | Record<string, unknown>, who?: Who): Promise<any[]> {
      const from = sent.length;
      const r = await post(message(typeof m === "string" ? { type: "text", text: { body: m } } : m, who));
      if (r.statusCode !== 200) throw new Error(`webhook ${r.statusCode} ${r.body}`);
      await run();
      return sent.slice(from).map((s) => s.message);
    },
    async clean() { await sql`truncate users, admin_sessions, wa_contacts, wa_events, wa_templates restart identity cascade`; smsNet.fail = false; texts.length = sent.length = mails.length = logs.length = net.fail.length = 0; jobs = []; mail.fail = false; files.clear(); geo.at = geo.around = null; geo.ai = false; clock = NOON.getTime(); },
    async close() { await app.close(); await sql.end(); },
  };
}
export type BotCtx = Awaited<ReturnType<typeof setupBot>>;
export const tap = (id: string, title = id) => ({ type: "interactive", interactive: { type: "button_reply", button_reply: { id, title } } });
export const textOf = (m: any): string => m.text?.body ?? m.interactive?.body.text ?? m.template?.name;
export const idsOf = (m: any): string[] => (m.interactive?.action.buttons?.map((b: any) => b.reply.id) ?? m.interactive?.action.sections?.[0].rows.map((r: any) => r.id) ?? []);
