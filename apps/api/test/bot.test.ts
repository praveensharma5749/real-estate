import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import { whatsappConfig } from "../src/config.js";
import { commandOf } from "../src/bot/runner.js";
import { intentOf } from "../src/bot/flows.js";
import { T } from "../src/bot/text.js";
import type { Flows } from "../src/bot/engine.js";
import { TEMPLATES, type Template } from "../src/bot/templates.js";
import { SendError, cloudClient, readInput, sign, toWhatsApp } from "../src/bot/whatsapp.js";
import { botQueue } from "../src/bot/queue.js";
import { createBot, type Wake } from "../src/bot/runner.js";
import { HOUR, MIN, NOON, TEST_URL, WA, idsOf, setupBot, tap, textOf } from "./bot-helpers.js";

const b = await setupBot();
beforeEach(() => b.clean());
afterAll(() => b.close());

const contact = async () => (await b.sql`select * from wa_contacts order by id limit 1`)[0];
const count = async (table: string) => (await b.sql`select count(*)::int as n from ${b.sql(table)}`)[0].n;
/** Through menu, notice and alerts. */
async function onboard(alerts: "yes" | "no" = "yes", who?: Parameters<typeof b.say>[1]) {
  await b.say("hi", who); await b.say(tap("sell"), who); await b.say(tap("yes"), who); await b.say(tap(alerts), who);
}
const notify = (contactId: number, key: string, over: object = {}) =>
  b.bot.notify({ contactId, template: "visit_reminder", params: ["2 BHK", "Sat 11 am"], dedupeKey: key, ...over });

describe("WAC webhook", () => {
  const check = (q: string) => b.app.inject({ method: "GET", url: `/webhooks/whatsapp?${q}` });
  it("WAC-001 answers Meta's check only with the right verify token", async () => {
    const ok = await check("hub.mode=subscribe&hub.verify_token=verify-me&hub.challenge=12345");
    expect([ok.statusCode, ok.body]).toEqual([200, "12345"]);
    expect((await check("hub.mode=subscribe&hub.verify_token=nope&hub.challenge=1")).statusCode).toBe(403);
    expect((await check("hub.challenge=1")).statusCode).toBe(403);
  });
  it("WAC-002 refuses a missing, wrong or altered signature and stores nothing", async () => {
    const body = JSON.stringify(b.message({ type: "text", text: { body: "hi" } }));
    expect((await b.post(body, "")).statusCode).toBe(401);
    expect((await b.post(body, sign(body, "other-secret"))).statusCode).toBe(401);
    expect((await b.post(body.replace("hi", "ho"), sign(body, WA.appSecret))).statusCode).toBe(401);
    expect(await count("wa_events")).toBe(0);
    expect((await b.post(body)).statusCode).toBe(200);
    expect(await count("wa_events")).toBe(1);
  });
  it("WAC-002 ignores events for another number", async () => {
    const r = await b.post(b.envelope({ messages: [{ id: "x", from: "91", type: "text", text: { body: "hi" } }] }, "999"));
    expect(r.statusCode).toBe(200);
    expect(await count("wa_events")).toBe(0);
  });
  it("WAC-002 the rest of the API still reads JSON", async () => {
    const r = await b.app.inject({ method: "POST", url: "/api/v1/auth/login", payload: { identifier: "a@b.co", password: "x" } });
    expect(r.statusCode).toBe(401);
  });
  it("WAC-003 saves first: a message whose worker was lost in a restart is still answered", async () => {
    await b.post(b.message({ type: "text", text: { body: "hi" } }));
    b.dropJobs();                                          // the server stopped here
    expect(b.sent).toHaveLength(0);
    await b.bot.minute(); await b.run();
    expect(b.sent).toHaveLength(1);
  });
  it("WAC-003 broken or unknown content is answered 200", async () => {
    for (const body of ["not json", "{}", "[]", '"x"', "null", b.envelope({ messages: "no" }), b.envelope({ messages: [null, {}, { id: "a" }], statuses: [null, {}] }), { entry: [{ changes: [{ field: "account_update" }] }] }])
      expect((await b.post(body)).statusCode).toBe(200);
    expect(await b.say({ type: "text" })).toHaveLength(1);
  });
  it("WAC-004 the same message twice is answered once", async () => {
    const m = b.message({ type: "text", text: { body: "hi" } });
    await b.post(m); await b.post(m); await b.run(); await b.post(m); await b.run();
    expect(b.sent).toHaveLength(1);
  });
  it("WAC-005 turns every kind of message into the internal format", () => {
    const cases: [any, unknown][] = [
      [{ type: "text", text: { body: "hi" } }, { type: "text", text: "hi" }],
      [tap("yes", "Yes"), { type: "choice", id: "yes", title: "Yes" }],
      [{ type: "interactive", interactive: { type: "list_reply", list_reply: { id: "buy", title: "Buy" } } }, { type: "choice", id: "buy", title: "Buy" }],
      [{ type: "button", button: { payload: "stop", text: "Stop updates" } }, { type: "choice", id: "stop", title: "Stop updates" }],
      [{ type: "location", location: { latitude: 26.9, longitude: 75.7, name: "Home" } }, { type: "location", lat: 26.9, lng: 75.7, name: "Home", address: undefined }],
      [{ type: "image", image: { id: "m1", mime_type: "image/jpeg", caption: "kitchen" } }, { type: "media", kind: "photo", mediaId: "m1", mime: "image/jpeg", caption: "kitchen" }],
      [{ type: "document", document: { id: "m2" } }, { type: "media", kind: "document", mediaId: "m2", mime: undefined, caption: undefined }],
      [{ type: "video", video: { id: "m3" } }, { type: "media", kind: "video", mediaId: "m3", mime: undefined, caption: undefined }],
      [{ type: "audio", audio: { id: "m4", voice: true } }, { type: "media", kind: "voice", mediaId: "m4", mime: undefined, caption: undefined }],
      [{ type: "contacts", contacts: [{ name: { formatted_name: "Ravi" }, phones: [{ wa_id: "919" }] }] }, { type: "contact", name: "Ravi", phone: "919" }],
      [{ type: "sticker" }, { type: "unsupported" }], [{ type: "something_new" }, { type: "unsupported" }],
      [{ type: "reaction" }, null], [{ type: "system" }, null],
    ];
    for (const [m, want] of cases) expect(readInput(m), m.type).toEqual(want);
  });
  it("WAC-005 reactions get no reply; the first ad is kept", async () => {
    await b.say({ type: "text", text: { body: "hi" }, referral: { source_type: "ad", source_id: "77", headline: "Flats in Jaipur", ctwa_clid: "c1" } });
    await b.say({ type: "text", text: { body: "hi" }, referral: { source_type: "ad", source_id: "88" } });
    expect(await b.say({ type: "reaction", reaction: { emoji: "👍" } })).toEqual([]);
    expect((await contact()).firstAd).toMatchObject({ sourceType: "ad", sourceId: "77", headline: "Flats in Jaipur", clickId: "c1" });
  });
});

describe("WAC-006 who is writing", () => {
  const all = () => b.sql`select id, wa_user_id, phone from wa_contacts order by id`;
  it("WAC-006 keeps both IDs, and replies by user ID when there is no number", async () => {
    await b.say("hi");
    expect((await all())[0]).toMatchObject({ waUserId: "IN.919812345678", phone: "919812345678" });
    await b.say("hi", { phone: null, id: "US.42" });
    expect(b.sent.at(-1)!.to).toEqual({ phone: null, waUserId: "US.42" });
    await b.say("hi", { phone: null });                  // null number: id becomes "IN.null", a third person
    expect(await all()).toHaveLength(3);
  });
  it("WAC-006 the same person with one ID missing stays one contact", async () => {
    await b.say("hi", { id: null });
    await b.say("hi");
    await b.say("hi", { phone: null, id: "IN.919812345678" });
    expect(await all()).toEqual([{ id: 1, waUserId: "IN.919812345678", phone: "919812345678" }]);
  });
  it("WAC-006 a number passed to someone else starts a new chat", async () => {
    await onboard();
    const r = await b.say("hi", { id: "IN.new-owner" });
    expect(idsOf(r[0])).toContain("sell");
    expect(await all()).toEqual([{ id: 1, waUserId: "IN.919812345678", phone: null }, { id: 2, waUserId: "IN.new-owner", phone: "919812345678" }]);
    expect((await b.sql`select 1 from wa_consents where contact_id = 2`)).toHaveLength(0);
  });
  it("WAC-006 a person who changes number stays the same contact", async () => {
    await b.say("hi");
    expect(await b.say({ type: "system", system: { type: "user_changed_user_id", wa_id: "919800000099", user_id: "IN.fresh" } })).toEqual([]);
    expect(await all()).toEqual([{ id: 1, waUserId: "IN.fresh", phone: "919800000099" }]);
  });
  it("WAC-006 two first messages at once make one contact", async () => {
    await Promise.all([1, 2, 3, 4].map(() => b.post(b.message({ type: "text", text: { body: "hi" } }))));
    expect(await all()).toHaveLength(1);
  });
});

describe("WAC-007 order and retries", () => {
  it("WAC-007 quick messages are handled in order, even by several workers at once", async () => {
    for (const m of [{ type: "text", text: { body: "hi" } }, tap("sell"), tap("yes"), tap("no")]) await b.post(b.message(m));
    await Promise.all([1, 2, 3].map(() => b.bot.handleContact(1)));
    expect(b.sent.map((s) => textOf(s.message))).toEqual([T.en.welcome, T.en.notice, T.en.alerts, T.en.listOnWeb("https://re.test")]);
  });
  it("WAC-007 a reply is retried in order while Meta is down, and sent once", async () => {
    b.net.fail.push(new SendError("503", true), new SendError("130429", true));
    await b.post(b.message({ type: "text", text: { body: "hi" } })); await b.post(b.message(tap("sell"))); await b.run();
    expect(b.sent).toHaveLength(0);
    await b.pass(5 * MIN);
    expect(b.sent.map((s) => textOf(s.message))).toEqual([T.en.welcome, T.en.notice]);
  });
  it("WAC-007 gives up after 5 tries, or at once when it can never work", async () => {
    b.net.fail.push(...Array.from({ length: 5 }, () => new SendError("500", true)));
    await b.say("hi"); await b.pass(30 * MIN);
    expect(await b.sql`select status, attempts from wa_messages where direction = 'out'`).toEqual([{ status: "failed", attempts: 5 }]);
    b.net.fail.push(new SendError("131026: not a WhatsApp number", false));
    await b.say("hi");
    expect((await b.sql`select status, attempts, error, cost from wa_messages where direction = 'out' order by id desc limit 1`)[0]).toMatchObject({ status: "failed", attempts: 1, error: "131026: not a WhatsApp number" });
  });
  it("WAC-007 a message that breaks us is tried 5 times, apologised for, and does not block the next one", async () => {
    let tries = 0;
    const flows: Flows = { start: { first: "a", finish: () => ({ type: "text", text: "end" }), steps: { a: { ask: () => ({ type: "text", text: "A?" }),
      read: (i) => { if (i.type === "text" && i.text === "boom") { tries++; throw new Error("bug"); } return i.type === "text" ? i.text : undefined; }, next: () => null } } } };
    const x = await setupBot({ flows });
    await x.say("boom"); await x.post(x.message({ type: "text", text: { body: "fine" } }));
    await x.pass(6 * MIN);
    expect(tries).toBe(5);
    expect(x.sent.map((s) => textOf(s.message))).toEqual([T.en.broke, "end"]);
    expect((await x.sql`select status, error from wa_events order by id limit 1`)[0]).toEqual({ status: "failed", error: "bug" });
    await x.close();
  });
});

describe("WAC-008 WAC-009 sending", () => {
  it("WAC-008 refuses anything over WhatsApp's limits", () => {
    const o = (n: number, title = "ok") => Array.from({ length: n }, (_, i) => ({ id: String(i), title }));
    expect(() => toWhatsApp({ type: "buttons", text: "q", buttons: o(4) })).toThrow(/buttons/);
    expect(() => toWhatsApp({ type: "buttons", text: "q", buttons: o(1, "x".repeat(21)) })).toThrow(/button title/);
    expect(() => toWhatsApp({ type: "buttons", text: "q", buttons: [{ id: "a", title: "A" }, { id: "a", title: "B" }] })).toThrow(/different ids/);
    expect(() => toWhatsApp({ type: "list", text: "q", button: "b", rows: o(11) })).toThrow(/list rows/);
    expect(() => toWhatsApp({ type: "list", text: "q", button: "b", rows: o(1, "x".repeat(25)) })).toThrow(/row title/);
    expect(() => toWhatsApp({ type: "list", text: "q", button: "b", rows: [{ id: "a", title: "A", description: "x".repeat(73) }] })).toThrow(/description/);
    expect(() => toWhatsApp({ type: "buttons", text: "x".repeat(1025), buttons: o(1) })).toThrow(/body/);
    expect(() => toWhatsApp({ type: "text", text: "x".repeat(4097) })).toThrow(/text/);
    expect(() => toWhatsApp({ type: "text", text: "" })).toThrow(/text/);
  });
  it("WAC-008 the Cloud API call: address, body, and which errors are worth retrying", async () => {
    const calls: any[] = [], answers = [
      { status: 200, body: { messages: [{ id: "wamid.1" }] } }, { status: 200, body: { messages: [{ id: "wamid.2" }] } },
      { status: 400, body: { error: { code: 131026, message: "undeliverable" } } }, { status: 400, body: { error: { code: 130429, message: "rate" } } }, { status: 503, body: {} }];
    vi.stubGlobal("fetch", async (url: string, init: any) => { calls.push({ url, body: JSON.parse(init.body), auth: init.headers.authorization }); const a = answers.shift()!; return new Response(JSON.stringify(a.body), { status: a.status }); });
    try {
      const c = cloudClient({ accessToken: "tok", phoneNumberId: "555", graphVersion: "v25.0" }), m = toWhatsApp({ type: "text", text: "hi" });
      expect(await c.send({ phone: "9198", waUserId: "IN.1" }, m)).toBe("wamid.1");
      expect(await c.send({ phone: null, waUserId: "IN.1" }, m)).toBe("wamid.2");
      expect(calls[0]).toMatchObject({ url: "https://graph.facebook.com/v25.0/555/messages", auth: "Bearer tok", body: { messaging_product: "whatsapp", to: "9198", type: "text", text: { body: "hi" } } });
      expect(calls[0].body.recipient).toBeUndefined();
      expect(calls[1].body).toMatchObject({ recipient: "IN.1" }); expect(calls[1].body.to).toBeUndefined();
      for (const retry of [false, true, true]) await expect(c.send({ phone: "9198" }, m)).rejects.toMatchObject({ retry });
    } finally { vi.unstubAllGlobals(); }
  });
  const status = (id: string, s: string, more = {}) => b.post(b.envelope({ statuses: [{ id, status: s, timestamp: "1", recipient_id: "919812345678", ...more }] }));
  it("WAC-009 keeps the furthest status, in any order", async () => {
    await b.say("hi");
    for (const s of ["read", "sent", "delivered", "read"]) await status("out-" + b.sent[0].id.slice(4), s);
    await b.run();
    expect((await b.sql`select status from wa_messages where direction = 'out'`)[0].status).toBe("read");
  });
  it("WAC-009 a failure keeps Meta's reason and costs nothing", async () => {
    await b.say("hi");
    await b.sql`update wa_messages set cost = 0.115 where direction = 'out'`;
    await status(b.sent[0].id, "failed", { errors: [{ code: 131047, title: "Re-engagement message" }] }); await b.run();
    expect((await b.sql`select status, error, cost from wa_messages where direction = 'out'`)[0]).toEqual({ status: "failed", error: "131047: Re-engagement message", cost: "0.0000" });
  });
  it("WAC-009 a status that arrives before our own note is applied later; an unknown one is dropped", async () => {
    await b.say("hi");
    await status("late", "delivered"); await status("never-ours", "read"); await b.run();
    await b.sql`update wa_messages set wa_message_id = 'late' where direction = 'out'`;
    await b.bot.minute(); await b.run();
    expect((await b.sql`select status from wa_messages where direction = 'out'`)[0].status).toBe("delivered");
    await b.pass(3 * MIN);
    expect(await b.sql`select 1 from wa_events where status = 'new'`).toHaveLength(0);
  });
});

describe("WAC-010 settings and privacy", () => {
  it("WAC-010 local, live, off, and half set up", () => {
    const four = { WHATSAPP_VERIFY_TOKEN: "a", WHATSAPP_APP_SECRET: "b", WHATSAPP_ACCESS_TOKEN: "c", WHATSAPP_PHONE_NUMBER_ID: "d" };
    expect(whatsappConfig({}, false)?.mode).toBe("local");
    expect(whatsappConfig({}, true)).toBeNull();
    expect(whatsappConfig(four, true)).toMatchObject({ mode: "live", dailyPeople: 250 });
    expect(() => whatsappConfig({ ...four, WHATSAPP_APP_SECRET: "" }, false)).toThrow(/Missing: WHATSAPP_APP_SECRET/);
  });
  it("WAC-010 logs hold no message text and no phone number", async () => {
    b.net.fail.push(new SendError("131026: x", false));
    await b.say("my secret sentence");
    expect(b.logs.length).toBeGreaterThan(0);
    expect(b.logs.join()).not.toMatch(/secret sentence|9812345678/);
  });
  it("WAC-010 raw events go after 7 days, chats 12 months after the last message", async () => {
    await onboard();
    await b.say("hi", { phone: "919800000002" });
    b.jump(new Date(NOON.getTime() + 8 * 24 * HOUR));
    await b.bot.nightly();
    expect(await count("wa_events")).toBe(0);
    expect(await count("wa_messages")).toBeGreaterThan(0);
    b.jump(new Date("2028-01-10T06:30:00Z")); await b.say("hi", { phone: "919800000002" });
    b.jump(new Date("2028-01-21T06:30:00Z")); await b.bot.nightly();
    expect((await b.sql`select distinct contact_id from wa_messages`).map((r) => r.contactId)).toEqual([2]);
  });
});

describe("CNV conversation", () => {
  it("CNV-001 hello gets the menu as a list, with no 'sorry'", async () => {
    const [m] = await b.say("Hi");
    expect(m.interactive.type).toBe("list");
    expect(idsOf(m)).toEqual(["rent_out", "find_rent", "sell", "buy", "lister", "language"]);
    expect(textOf(m)).toBe(T.en.welcome);
  });
  it("CNV-001 understands a clear first sentence in English, Hinglish and Hindi; otherwise shows the menu", async () => {
    const want: [string, string | undefined][] = [
      ["I want to sell my flat", "sell"], ["Flat kiraye par dena hai", "rent_out"], ["mujhe 2bhk kiraye pe chahiye", "find_rent"], ["2bhk on rent chahiye", "find_rent"],
      ["I need a 2 BHK on rent", "find_rent"], ["ghar kharidna hai", "buy"], ["I am a broker", "lister"], ["मुझे अपना घर बेचना है", "sell"], ["घर किराये पर चाहिए", "find_rent"],
      ["buy or sell?", undefined], ["Hello", undefined], ["bestseller", undefined], ["2bhk near Vaishali Nagar under 15k", undefined]];
    for (const [text, intent] of want) expect(intentOf(text), text).toBe(intent);
    expect(textOf((await b.say("I want to sell my flat"))[0])).toBe(T.en.notice);
  });
  it("CNV-002 goes on from the same step hours later; typed titles and numbers work like taps", async () => {
    await b.say("hi"); await b.say("3");
    b.jump(new Date(NOON.getTime() + 20 * HOUR));
    expect(textOf((await b.say("agree, i'm 18+"))[0])).toBe(T.en.alerts);
  });
  it("CNV-002 repeats a question that was not understood, once for a whole album", async () => {
    await b.say("hi"); await b.say(tap("sell"));
    const [again] = await b.say("what?");
    expect(textOf(again)).toBe(`${T.en.sorry}\n\n${T.en.notice}`);
    expect(idsOf(again)).toEqual(["yes", "no"]);
    const n = b.sent.length;
    for (let i = 0; i < 8; i++) await b.post(b.message({ type: "image", image: { id: `p${i}` } }));
    await b.run();
    expect(b.sent.length - n).toBe(1);
  });
  it("CNV-002 no message holds more than one question mark, except the notice's single combined question", () => {
    for (const t of [T.en, T.hi]) for (const [k, v] of Object.entries(t)) if (typeof v === "string") expect((v.match(/\?/g) ?? []).length, k).toBeLessThanOrEqual(1);
  });
  it("CNV-002 a session saved for a step that no longer exists starts again", async () => {
    await b.say("hi");
    await b.sql`update wa_conversations set step = 'gone'`;
    expect(textOf((await b.say("hello"))[0])).toBe(T.en.welcome);
  });
  it("CNV-003 commands work at every step and leave the question open", async () => {
    await b.say("hi"); await b.say(tap("sell"));
    expect(textOf((await b.say("HELP!"))[0])).toBe(T.en.help);
    expect(textOf((await b.say("login"))[0])).toContain("https://re.test/login");
    expect(textOf((await b.say(tap("yes")))[0])).toBe(T.en.alerts);
    expect(textOf((await b.say(" Menu "))[0])).toBe(T.en.welcome);
  });
  it("CNV-003 Hindi commands work; a word inside a sentence is not a command", () => {
    const c = (text: string) => commandOf({ type: "text", text });
    expect(["मेनू", "मदद", "बंद", "शुरू", "एजेंट", "लॉगिन", "मेरा डेटा", "मेरा डेटा हटाओ"].map(c)).toEqual(["menu", "help", "stop", "start", "agent", "login", "my data", "delete me"]);
    expect(["please help me sell", "stop by tomorrow", "constructor", ""].map(c)).toEqual([undefined, undefined, undefined, undefined]);
  });
  it("CNV-004 asks for consent once, stores version and language, and asks again when the wording changes", async () => {
    await onboard();
    expect(await b.sql`select purpose, granted, version, language from wa_consents order by id`).toEqual([
      { purpose: "privacy", granted: true, version: "2026-12", language: "en" }, { purpose: "age_18_plus", granted: true, version: "2026-12", language: "en" },
      { purpose: "alerts", granted: true, version: "2026-12", language: "en" }]);
    await b.say("hi");
    expect(textOf((await b.say(tap("sell")))[0])).toContain("https://re.test/register");
    await b.sql`update wa_consents set version = '2025-01' where purpose = 'privacy'`;
    await b.say("hi");
    expect(textOf((await b.say(tap("sell")))[0])).toBe(T.en.notice);
  });
  it("CNV-004 'No thanks' ends politely, keeps no answers, and is asked again next time", async () => {
    await b.say("hi"); await b.say(tap("buy"));
    expect(textOf((await b.say(tap("no")))[0])).toBe(T.en.declined);
    expect(await count("wa_conversations")).toBe(0);
    await b.say("hi");
    expect(textOf((await b.say(tap("buy")))[0])).toBe(T.en.notice);
  });
  it("CNV-005 stop works at once by word or button and cancels what is waiting; start turns alerts on", async () => {
    await onboard();
    const on = async () => (await b.sql`select granted from wa_consents where purpose = 'alerts' order by id desc limit 1`)[0].granted;
    await notify(1, "later", { sendAfter: new Date(NOON.getTime() + HOUR) });
    expect(textOf((await b.say("STOP"))[0])).toBe(T.en.stopped);
    expect(await on()).toBe(false);
    expect((await b.sql`select status from wa_notifications`)[0].status).toBe("skipped");
    expect(textOf((await b.say("start"))[0])).toBe(T.en.started);
    expect(await on()).toBe(true);
    await b.say({ type: "button", button: { payload: "stop", text: "Stop updates" } });
    expect(await on()).toBe(false);
  });
  it("CNV-005 'start' from someone new is just a hello", async () => {
    expect(textOf((await b.say("start"))[0])).toBe(T.en.welcome);
    expect(await count("wa_consents")).toBe(0);
  });
  it("CNV-006 each choice leads to what works today", async () => {
    await onboard();
    const after = async (id: string) => { await b.say("menu"); return textOf((await b.say(tap(id)))[0]); };
    expect(await after("rent_out")).toBe(T.en.listOnWeb("https://re.test"));
    expect(await after("lister")).toBe(T.en.listerOnWeb("https://re.test"));
    expect(await after("find_rent")).toBe(T.en.searchNotOpen);
    expect(await after("buy")).toBe(T.en.searchNotOpen);
  });
  it("CNV-007 my data shows what we hold with the number masked", async () => {
    await onboard("no");
    const text = textOf((await b.say("my data"))[0]);
    expect(text).toContain("••••••5678"); expect(text).not.toContain("919812345678");
    expect(text).toContain("Priya Sharma"); expect(text).toContain("Updates: No, 20 Jan 2027"); expect(text).toContain("18 or older: Yes");
  });
  it("CNV-007 delete me erases everything after one goodbye; 'no' erases nothing", async () => {
    await onboard();
    await notify(1, "n", { sendAfter: new Date(NOON.getTime() + HOUR) });
    await b.say("delete me");
    expect(textOf((await b.say(tap("no")))[0])).toBe(T.en.kept);
    expect(await count("wa_contacts")).toBe(1);
    await b.post(b.envelope({ statuses: [{ id: b.sent[0].id, status: "delivered", recipient_id: "919812345678" }] }));
    await b.say("delete me");
    const last = b.message(tap("yes"));
    await b.post(last); await b.run();
    expect(textOf(b.sent.at(-1)!.message)).toBe(T.en.deleted);
    for (const t of ["wa_contacts", "wa_messages", "wa_consents", "wa_conversations", "wa_notifications"]) expect(await count(t), t).toBe(0);
    expect(await b.sql`select 1 from wa_events where payload is not null or contact_id is not null`).toHaveLength(0);
    await b.post(last); await b.run();                      // Meta repeats the last message: still gone
    await b.post(b.envelope({ statuses: [{ id: b.sent.at(-1)!.id, status: "read", recipient_id: "919812345678" }] })); await b.pass(3 * MIN);
    expect(JSON.stringify(await b.sql`select * from wa_events`)).not.toContain("919812345678");
    expect(await count("wa_contacts")).toBe(0);
  });
  it("CNV-007 the goodbye is not lost when Meta is down; the data goes once it is out", async () => {
    await onboard(); await b.say("delete me");
    b.net.fail.push(new SendError("503", true));
    await b.say(tap("yes"));
    expect(await count("wa_contacts")).toBe(1);
    await b.pass(2 * MIN);
    expect(textOf(b.sent.at(-1)!.message)).toBe(T.en.deleted);
    expect(await count("wa_contacts")).toBe(0);
  });
  it("CNV-008 agent emails the team once an hour, and never claims it when it failed", async () => {
    await b.say("My tap is leaking");
    b.mail.fail = true;
    expect(textOf((await b.say("agent"))[0])).toBe(T.en.agentNobody);
    b.mail.fail = false;
    await b.say("please call <me>");
    expect(textOf((await b.say("agent"))[0])).toBe(T.en.agentTold);
    expect(b.mails[0]).toMatchObject({ to: "team@example.com" });
    expect(b.mails[0].text).toContain("+919812345678"); expect(b.mails[0].text).toContain("please call <me>"); expect(b.mails[0].html).not.toContain("<me>");
    expect(textOf((await b.say("agent"))[0])).toBe(T.en.agentAlready);
    expect(b.mails).toHaveLength(1);
    const x = await setupBot({ wa: { teamEmail: undefined } });
    expect(textOf((await x.say("agent", { phone: "919800000003" }))[0])).toBe(T.en.agentNobody);
    await x.close();
  });
  it("CNV-009 speaks Hindi to a Hindi first message, and switches from the menu", async () => {
    expect(textOf((await b.say("नमस्ते"))[0])).toBe(T.hi.welcome);
    expect(textOf((await b.say(tap("language")))[0])).toBe(T.en.welcome);
    expect(textOf((await b.say("हिन्दी"))[0])).toBe(T.hi.welcome);
    expect((await contact()).language).toBe("hi");
    expect(textOf((await b.say("बेचना है"))[0])).toBe(T.hi.notice);
  });
  it("CNV-009 every message in both languages fits WhatsApp's limits", async () => {
    for (const lang of ["hello", "नमस्ते"]) {
      const who = { phone: lang === "hello" ? "919800000011" : "919800000012" };
      for (const m of [lang, "help", "my data", "login", "stop", "delete me", tap("no"), "menu", tap("lister"), tap("yes"), tap("yes"), "menu", tap("buy")]) expect((await b.say(m, who)).length).toBe(1);
    }
  });
  it("CNV-009 more than 30 messages in a minute: one warning, then silence until the minute is over", async () => {
    for (let i = 0; i < 35; i++) await b.post(b.message({ type: "text", text: { body: "help" } }));
    await b.run();
    expect(b.sent).toHaveLength(31);
    expect(textOf(b.sent.at(-1)!.message)).toBe(T.en.slowDown);
    b.jump(new Date(NOON.getTime() + 2 * MIN));
    expect(await b.say("help")).toHaveLength(1);
  });
  it("CNV-009 a blocked contact gets no answer", async () => {
    await b.say("hi"); await b.sql`update wa_contacts set blocked_at = now()`;
    expect(await b.say("hi")).toEqual([]);
  });
  it("CNV-009 a secret answer is not kept anywhere, right or wrong, or when handling it fails", async () => {
    let used = "";
    const flows: Flows = { start: { first: "pw", finish: () => ({ type: "text", text: "ok" }), steps: { pw: { secret: true, ask: () => ({ type: "text", text: "Password?" }),
      read: (i) => { if (i.type !== "text" || i.text === "hello") return undefined; if (i.text === "PRIYboom") throw new Error("bug"); return i.text.length === 8 ? i.text : undefined; },
      next: (c) => { used = String(c.answers.pw); return null; } } } } };
    const x = await setupBot({ flows });
    await x.say("hello"); await x.say("PRIY19"); await x.say("PRIYboom"); await x.pass(6 * MIN); await x.say("PRIY1990");
    expect(used).toBe("PRIY1990");
    const all = JSON.stringify([await x.sql`select * from wa_messages`, await x.sql`select * from wa_events`, await x.sql`select * from wa_conversations`, x.logs]);
    expect(all).not.toContain("PRIY");
    expect(all).toContain("[hidden]");
    await x.close();
  });
});

describe("NTF notifications", () => {
  const state = async (key: string) => (await b.sql`select status, reason, send_after from wa_notifications where dedupe_key = ${key}`)[0];
  const tick = async () => { await b.bot.minute(); await b.run(); };
  const later = (h: number) => b.jump(new Date(NOON.getTime() + h * HOUR));
  const approve = (name: string, lang = "en") => b.sql`insert into wa_templates (name, language, status) values (${name}, ${lang}, 'approved')`;

  it("NTF-001 inside 24 hours a normal message, with a stop button", async () => {
    await onboard(); await notify(1, "a"); await tick();
    const m = b.sent.at(-1)!.message;
    expect(textOf(m)).toBe("Reminder: the visit to 2 BHK is on Sat 11 am. Are you coming?");
    expect(idsOf(m)).toEqual(["visit_yes", "visit_no", "stop"]);
    expect((await state("a")).status).toBe("sent");
  });
  it("NTF-001 after 24 hours the approved template, in their language or English; none approved = not sent", async () => {
    await onboard(); await b.sql`update wa_contacts set language = 'hi'`; later(24);
    await notify(1, "none"); await tick();
    expect(await state("none")).toMatchObject({ status: "skipped", reason: "24-hour window closed and no approved template" });
    await approve("visit_reminder"); await notify(1, "en"); await tick();
    expect(b.sent.at(-1)!.message.template).toMatchObject({ name: "visit_reminder", language: { code: "en" }, components: [
      { type: "body", parameters: [{ type: "text", text: "2 BHK" }, { type: "text", text: "Sat 11 am" }] },
      ...["visit_yes", "visit_no", "stop"].map((payload, i) => ({ type: "button", sub_type: "quick_reply", index: String(i), parameters: [{ type: "payload", payload }] }))] });
    await approve("visit_reminder", "hi"); await notify(1, "hi"); await tick();
    expect(b.sent.at(-1)!.message.template.language.code).toBe("hi");
  });
  it("NTF-002 only to people who said yes, checked when sending", async () => {
    await onboard("no"); await notify(1, "a"); await tick();
    expect(await state("a")).toMatchObject({ status: "skipped", reason: "alerts are off" });
    await b.say("start"); await notify(1, "b"); await b.sql`update wa_contacts set blocked_at = now()`; await tick();
    expect((await state("b")).status).toBe("skipped");
  });
  it("NTF-003 waits for 8 am at night unless urgent", async () => {
    b.jump(new Date("2027-01-20T15:25:00Z")); await onboard();                // 8:55 pm
    b.jump(new Date("2027-01-20T15:30:00Z"));                                  // 9:00 pm
    await notify(1, "night"); await notify(1, "urgent", { urgent: true }); await tick();
    expect((await state("urgent")).status).toBe("sent");
    expect(await state("night")).toMatchObject({ status: "waiting", reason: "quiet hours", sendAfter: new Date("2027-01-21T02:30:00Z") });
    b.jump(new Date("2027-01-21T02:29:00Z")); await tick(); expect((await state("night")).status).toBe("waiting");
    b.jump(new Date("2027-01-21T02:30:00Z")); await tick(); expect((await state("night")).status).toBe("sent");
  });
  it("NTF-003 a reminder that waited past its use is dropped", async () => {
    b.jump(new Date("2027-01-20T16:00:00Z")); await onboard();                // 9:30 pm
    await notify(1, "visit", { expiresAt: new Date("2027-01-21T02:00:00Z") }); await tick();
    b.jump(new Date("2027-01-21T02:30:00Z")); const n = b.sent.length; await tick();
    expect(b.sent).toHaveLength(n);
    expect(await state("visit")).toMatchObject({ status: "skipped", reason: "too late to be useful" });
  });
  it("NTF-004 first 1,000 service messages of the India month are free, then the rate; templates always cost", async () => {
    await onboard();
    const cost = async () => (await b.sql`select category, cost from wa_messages where direction = 'out' order by id desc limit 1`)[0];
    const fill = (n: number, at: string) => b.sql`insert into wa_messages (contact_id, direction, category, status, sent_at) select 1, 'out', 'service', 'sent', ${new Date(at)} from generate_series(1, ${n}::int)`;
    await fill(2000, "2026-12-31T18:29:00Z");                                  // still December in India
    await b.say("help"); expect(await cost()).toEqual({ category: "service", cost: "0.0000" });
    const [{ n }] = await b.sql`select count(*)::int as n from wa_messages where category = 'service' and sent_at > '2027-01-01'`;
    await fill(999 - n, "2026-12-31T18:31:00Z");
    await b.say("help"); expect((await cost()).cost).toBe("0.0000");           // the 1,000th
    await b.say("help"); expect((await cost()).cost).toBe("0.1150");           // the 1,001st
    later(25); await approve("visit_reminder"); await notify(1, "t"); await tick();
    expect(await cost()).toEqual({ category: "utility", cost: "0.1150" });
    await approve("new_match"); await notify(1, "m", { template: "new_match", params: ["3", "2 BHK"] }); await tick();
    expect(await cost()).toEqual({ category: "marketing", cost: "0.8631" });
  });
  it("NTF-005 holds new people at the daily limit, not those already counted", async () => {
    const x = await setupBot({ wa: { dailyPeople: 2 } });
    await x.sql`insert into wa_templates (name, language, status) values ('visit_reminder', 'en', 'approved')`;
    await x.sql`insert into wa_contacts (phone, last_inbound_at) select '91980000010' || g, ${new Date(NOON.getTime() - 48 * HOUR)} from generate_series(1, 3) g`;
    await x.sql`insert into wa_consents (contact_id, purpose, granted, version, language) select id, 'alerts', true, 'x', 'en' from wa_contacts`;
    const plan = (contactId: number, k: string) => x.bot.notify({ contactId, template: "visit_reminder", params: ["a", "b"], dedupeKey: k });
    await plan(1, "1"); await plan(2, "2"); await plan(3, "3"); await plan(1, "1b");
    await x.bot.minute(); await x.run();
    expect(x.sent.map((s) => s.to.phone).sort()).toEqual(["919800000101", "919800000101", "919800000102"]);
    expect((await x.sql`select reason from wa_notifications where dedupe_key = '3'`)[0].reason).toBe("Meta's daily limit of people");
    x.jump(new Date(NOON.getTime() + 24 * HOUR + MIN)); await x.bot.minute(); await x.run();
    expect(x.sent.at(-1)!.to.phone).toBe("919800000103");
    await x.close();
  });
  it("NTF-006 the same event is sent once", async () => {
    await onboard(); const n = b.sent.length;
    await notify(1, "same"); await notify(1, "same"); await tick(); await notify(1, "same"); await tick();
    expect(b.sent.length - n).toBe(1);
  });
  it("NTF-007 one marketing message a day", async () => {
    await onboard();
    const match = (k: string) => notify(1, k, { template: "new_match", params: ["3", "2 BHK"] });
    await match("a"); await match("b"); await notify(1, "utility"); await tick();
    expect((await state("a")).status).toBe("sent"); expect((await state("utility")).status).toBe("sent");
    expect(await state("b")).toMatchObject({ status: "waiting", reason: "one marketing message a day" });
    b.jump(new Date("2027-01-21T02:30:00Z")); await tick();
    expect((await state("b")).status).toBe("sent");
  });
  it("NTF-008 every template follows Meta's rules in both languages", () => {
    for (const [name, t] of Object.entries<Template>(TEMPLATES)) for (const lang of ["en", "hi"] as const) {
      const body = t.body[lang], found = [...body.matchAll(/\{\{(\d+)\}\}/g)].map((m) => Number(m[1]));
      expect(name).toMatch(/^[a-z0-9_]+$/);
      expect(found, `${name} ${lang}`).toEqual(t.examples.map((_, i) => i + 1));
      expect(body, `${name} ${lang}`).not.toMatch(/^\s*\{\{|\}\}[\s.।"]*$/);
      expect(body.length).toBeLessThanOrEqual(1024);
      expect(() => toWhatsApp({ type: "buttons", text: body, buttons: [...(t.buttons ?? []).map((x) => ({ id: x.id, title: x.title[lang] })), { id: "stop", title: T[lang].stopButton }] }), `${name} ${lang}`).not.toThrow();
    }
  });
  it("NTF-008 a wrong number of values is refused when planned; line breaks are removed", async () => {
    await onboard();
    await expect(b.bot.notify({ contactId: 1, template: "visit_reminder", params: ["one"], dedupeKey: "x" })).rejects.toThrow(/needs 2 values/);
    await notify(1, "nl", { params: ["2 BHK\n\n flat", "Sat"] }); await tick();
    expect(textOf(b.sent.at(-1)!.message)).toContain("the visit to 2 BHK flat is on Sat");
  });
});

describe("ADR-0010 real job queue", () => {
  it("WAC-003 WAC-007 pg-boss wakes the bot, retries a failed send, and picks up work left by a restart", async () => {
    const log: any = { info() {}, warn() {}, error() {} };
    const sent: string[] = []; let fails = 1;
    const make = (wake?: Wake) => {
      const q = botQueue(TEST_URL, log, "pgboss_test");
      const bot = createBot({ app: { sql: b.sql, mailer: { async send() {} } } as any, sms: null, log, wake: wake ?? q.wake, webBaseUrl: "https://re.test", dailyPeople: 250,
        client: { async media() { return Buffer.alloc(0); }, async send(_t, m) { if (fails-- > 0) throw new SendError("503", true); sent.push(textOf(m)); return `q-${sent.length}`; } } });
      return { q, bot };
    };
    const event = (id: string, text: string) => ({ kind: "message" as const, key: id, sender: { phone: "919812345678" }, payload: { id, from: "919812345678", type: "text", text: { body: text } } });
    const until = async (n: number) => { for (let i = 0; i < 100 && sent.length < n; i++) await new Promise((r) => setTimeout(r, 100)); expect(sent).toHaveLength(n); };
    const one = make(); await one.q.start(one.bot);
    await one.bot.receive([event("e1", "hi")]);
    await until(1);                                         // failed once, sent about 5 seconds later
    await one.q.stop();
    await make({ async contact() {}, async status() {} }).bot.receive([event("e2", "help")]);     // saved, but its wake-up is lost
    const two = make(); await two.q.start(two.bot);
    await until(2); await two.q.stop();
    expect(sent).toEqual([T.en.welcome, T.en.help]);
  }, 30_000);
});
