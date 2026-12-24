import type { FastifyBaseLogger } from "fastify";
import type { AppDeps } from "../deps.js";
import type { Sql } from "../db.js";
import { deleteUser } from "../users.js";
import { back, begin, isSecret, plain, setLang, turn, type Flows, type Session, type StepCtx, type Turn } from "./engine.js";
import { FLOWS, consent, intentOf, saveConsent } from "./flows.js";
import { plainChange } from "./listing.js";
import { accountOf, chatLink } from "./signup.js";
import type { SmsSender } from "./sms.js";
import { costOf, decide, planNotification, type Notification } from "./notify.js";
import { T } from "./text.js";
import type { Input, Lang, Reply } from "./types.js";
import { SendError, readAd, readIdentityChange, readInput, toWhatsApp, type MessageEvent, type Sender, type StatusEvent, type WaClient } from "./whatsapp.js";

/** Tells the background worker to look at something. Losing a call is harmless: `minute()` finds it again (ADR-0010). */
export interface Wake { contact(id: number, delayMs?: number): Promise<void>; status(eventId: number): Promise<void> }
export interface BotDeps {
  app: AppDeps; client: WaClient; wake: Wake; log: FastifyBaseLogger;
  sms: SmsSender | null; ourNumber?: string;
  webBaseUrl: string; dailyPeople: number; teamEmail?: string;
  flows?: Flows; now?: () => Date;
}
export interface Bot {
  /** Saves webhook events; the only work done while Meta waits (WAC-003). */
  receive(events: (MessageEvent | StatusEvent)[]): Promise<void>;
  handleContact(contactId: number): Promise<void>;
  handleStatus(eventId: number): Promise<void>;
  minute(): Promise<void>;
  nightly(): Promise<void>;
  notify(n: Notification): Promise<void>;
  /** The same, for an account; nothing happens when no chat is linked to it. */
  notifyUser(userId: number, n: Omit<Notification, "contactId">): Promise<void>;
}

const SEC = 1000, MIN = 60 * SEC, DAY = 24 * 60 * MIN;
const EVENT_WAITS = [2 * SEC, 5 * SEC, 15 * SEC, 30 * SEC];          // 5 tries in about a minute
const SEND_WAITS = [5 * SEC, 40 * SEC, 2 * MIN, 10 * MIN];           // 5 tries in about 13 minutes
export const FLOOD_LIMIT = 30, PHOTO_LIMIT = 60;
const RAW_EVENT_DAYS = 7, CHAT_MONTHS = 12;                          // WAC-010
const RANK: Record<string, number> = { queued: 0, sent: 1, delivered: 2, read: 3, played: 3 };

// CNV-003: only when the whole message is the command
const COMMANDS = new Map(Object.entries({
  menu: "menu", help: "help", stop: "stop", start: "start", agent: "agent", login: "login", "my data": "my data", "delete me": "delete me",
  "मेनू": "menu", "मेन्यू": "menu", "मदद": "help", "बंद": "stop", "बंद करो": "stop", "शुरू": "start", "एजेंट": "agent", "लॉगिन": "login",
  back: "back", "पीछे": "back", "my listings": "my listings", "मेरी लिस्टिंग": "my listings",
  "मेरा डेटा": "my data", "मेरा डेटा हटाओ": "delete me",
}).map(([k, v]) => [k.normalize("NFC"), v]));
export function commandOf(input: Input): string | undefined {
  if (input.type === "choice") return input.id === "stop" ? "stop" : undefined;       // "Stop updates" button
  return input.type === "text" ? COMMANDS.get(plain(input.text)) : undefined;
}
const describe = (i: Input) => i.type === "text" ? i.text : i.type === "choice" ? i.title : i.type === "location" ? `[location ${i.lat}, ${i.lng}]`
  : i.type === "media" ? `[${i.kind}]${i.caption ? ` ${i.caption}` : ""}` : `[${i.type}]`;
export const maskPhone = (p: string | null) => (p ? `••••••${p.slice(-4)}` : null);

export function createBot(d: BotDeps): Bot {
  const { log } = d, { sql, mailer } = d.app;
  const svc = { log, app: d.app, sms: d.sms, client: d.client, ourNumber: d.ourNumber };
  const flows = d.flows ?? FLOWS;
  const now = d.now ?? (() => new Date());
  /** One contact at a time, for both answering and sending (WAC-007). Does not block the webhook. */
  const lock = (tx: Sql, contactId: number) => tx`select pg_advisory_xact_lock(6, ${contactId}::int)`;
  const inTx = <R>(fn: (tx: Sql) => Promise<R>) => sql.begin((tx) => fn(tx as unknown as Sql)) as Promise<R>;

  // ---------------------------------------------------------------- incoming
  /** WAC-006: Meta's user ID first, then the phone number. */
  async function contactFor(tx: Sql, s: Sender, first: string | undefined): Promise<number> {
    const byId = s.waUserId ? (await tx`select id, phone from wa_contacts where wa_user_id = ${s.waUserId}`)[0] : undefined;
    const byPhone = s.phone ? (await tx`select id, wa_user_id from wa_contacts where phone = ${s.phone}`)[0] : undefined;
    // The number is known under a different user ID: it was passed on, so the old contact must not keep it.
    const other = byPhone && byPhone.id !== byId?.id && (byId || (byPhone.waUserId && s.waUserId)) ? byPhone : undefined;
    if (other?.waUserId) await tx`update wa_contacts set phone = null where id = ${other.id}`;
    const phone = other && !other.waUserId ? null : s.phone ?? null;      // held by a contact with no ID: leave it there
    const found = byId ?? (other ? undefined : byPhone);
    if (found) {
      await tx`update wa_contacts set wa_user_id = coalesce(${s.waUserId ?? null}, wa_user_id), phone = coalesce(${phone}, phone),
        profile_name = coalesce(${s.name ?? null}, profile_name) where id = ${found.id}`;
      return found.id;
    }
    const lang: Lang = first && /\p{Script=Devanagari}/u.test(first) ? "hi" : "en";       // CNV-009
    const [c] = await tx`insert into wa_contacts (wa_user_id, phone, profile_name, language)
      values (${s.waUserId ?? null}, ${phone}, ${s.name ?? null}, ${lang}) returning id`;
    return c.id;
  }

  async function receive(events: (MessageEvent | StatusEvent)[]) {
    if (!events.length) return;
    const contacts = new Set<number>(), statuses: number[] = [];
    await inTx(async (tx) => {
      await tx`select pg_advisory_xact_lock(5, 0)`;        // two first messages at once must not make two contacts
      for (const e of events) {
        if (e.kind === "status") {
          const [r] = await tx`insert into wa_events (key, kind, payload, received_at) values (${e.key}, 'status', ${tx.json(e.payload)}, ${now()})
            on conflict (key) do nothing returning id`;
          if (r) statuses.push(r.id);
          continue;
        }
        if ((await tx`select 1 from wa_events where key = ${e.key}`).length) continue;     // WAC-004
        const id = await contactFor(tx, e.sender, e.payload?.text?.body);
        const at = new Date(Math.min(Number(e.payload.timestamp) * 1000 || now().getTime(), now().getTime()));
        const ad = readAd(e.payload);
        // A notice from Meta is not the person writing: it must not open the 24-hour window
        if (e.payload.type !== "system") await tx`update wa_contacts set last_inbound_at = greatest(last_inbound_at, ${at}) where id = ${id}`;
        if (ad) await tx`update wa_contacts set first_ad = coalesce(first_ad, ${tx.json(ad)}) where id = ${id}`;
        await tx`insert into wa_events (key, kind, contact_id, payload, received_at, next_try_at)
          values (${e.key}, 'message', ${id}, ${tx.json(e.payload)}, ${now()}, ${now()})`;
        contacts.add(id);
      }
    });
    for (const id of contacts) await d.wake.contact(id);
    for (const id of statuses) await d.wake.status(id);
  }

  // ---------------------------------------------------------------- answering
  const queueReply = (tx: Sql, contactId: number, r: Reply) => tx`insert into wa_messages (contact_id, direction, body, content, category, status, created_at, next_try_at)
    values (${contactId}, 'out', ${r.text}, ${tx.json(toWhatsApp(r) as any)}, 'service', 'queued', ${now()}, ${now()})`;

  async function setAlerts(c: StepCtx, on: boolean) {
    if ((await consent(c.sql, c.contactId, "alerts"))?.granted !== on) await saveConsent(c, "alerts", on);
    if (!on) await c.sql`update wa_notifications set status = 'skipped', reason = 'alerts are off' where contact_id = ${c.contactId} and status = 'waiting'`;
  }

  async function askTeam(c: StepCtx, contact: any): Promise<string> {
    if (contact.agentRequestedAt && c.now.getTime() - contact.agentRequestedAt.getTime() < 60 * MIN) return c.t.agentAlready;
    if (!d.teamEmail) return c.t.agentNobody;
    const [last] = await c.sql`select body from wa_messages where contact_id = ${c.contactId} and direction = 'in' order by id desc offset 1 limit 1`;
    const text = `${contact.profileName ?? "Someone"} asked for a person on WhatsApp.\n\nNumber: ${contact.phone ? `+${contact.phone}` : "hidden by the user"}\nLast message: ${last?.body ?? "none"}`;
    try { await mailer.send({ to: d.teamEmail, subject: "WhatsApp: someone asked for a person", text, html: `<pre>${text.replace(/[&<>]/g, (x) => `&#${x.charCodeAt(0)};`)}</pre>` }); }
    catch (err) { log.error({ err }, "agent request email failed"); return c.t.agentNobody; }
    await c.sql`update wa_contacts set agent_requested_at = ${c.now} where id = ${c.contactId}`;
    return c.t.agentTold;
  }

  async function myData(c: StepCtx, contact: any): Promise<string> {
    const rows = await c.sql`select distinct on (purpose) purpose, granted, created_at from wa_consents where contact_id = ${c.contactId} order by purpose, id desc`;
    const [n] = await c.sql`select count(*)::int as n from wa_messages where contact_id = ${c.contactId}`;
    const day = (x: Date) => x.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Kolkata" });
    return c.t.myData({
      phone: maskPhone(contact.phone) ?? c.t.none, name: contact.profileName ?? c.t.none, messages: n.n,
      language: c.lang === "hi" ? c.t.hindi : c.t.english,
      consents: rows.map((r) => `${c.t.consentName[r.purpose]}: ${r.granted ? c.t.yes : c.t.no}, ${day(r.createdAt)}`).join("\n") || c.t.none,
    });
  }

  async function respond(c: StepCtx, contact: any, session: Session | null, input: Input): Promise<Turn> {
    const say = (text: string): Turn => ({ replies: [{ type: "text", text }], session });
    switch (commandOf(input)) {
      case "menu": return begin(flows, "start", c);
      case "help": return say(c.t.help);
      case "stop": await setAlerts(c, false); return say(c.t.stopped);
      case "start":
        // Someone new may simply write "start"; alerts need the privacy notice first (CNV-004)
        if (!(await consent(c.sql, c.contactId, "privacy"))?.granted) return begin(flows, "start", c);
        await setAlerts(c, true); return say(c.t.started);
      case "agent": return say(await askTeam(c, contact));
      case "login": {
        const a = await accountOf(c);
        return say(a ? c.t.loginLink(await chatLink(c, "login", a.id)) : c.t.noAccount(d.webBaseUrl));
      }
      case "my data": return say(await myData(c, contact));
      case "delete me": return begin(flows, "delete", c);
      case "back": { const r = await back(flows, session, c); if (r) return r; break; }
      case "my listings": return begin(flows, "mine", c);
    }
    // CLS-007: the property owner opens the broker's link
    const code = input.type === "text" ? /^owner ([a-z0-9]{8})$/.exec(plain(input.text))?.[1] : undefined;
    if (code && flows.owner) return begin(flows, "owner", c, { code: code.toUpperCase() });
    // CLS-009: "rent 18000" or "sold", when no other question is open
    const idle = !session || (session.flow === "start" && session.step === "menu");
    const change = idle && flows.edit && input.type === "text" && !intentOf(input.text) ? await plainChange(flows, c, input) : null;
    return change ?? turn(flows, "start", session, input, c);
  }

  const loadSession = async (tx: Sql, id: number) =>
    ((await tx`select flow, step, answers from wa_conversations where contact_id = ${id}`)[0] ?? null) as Session | null;

  /** Handles the oldest waiting message. Everything it changes is saved together, or not at all. */
  const answerNext = (contactId: number, seen: { eventId?: number }) => inTx(async (tx): Promise<"done" | "none" | Date> => {
    await lock(tx, contactId);
    const [e] = await tx`select id, key, payload, received_at, next_try_at from wa_events where contact_id = ${contactId} and status = 'new' order by id limit 1`;
    if (!e) return "none";
    if (e.nextTryAt > now()) return e.nextTryAt as Date;
    seen.eventId = e.id;
    const finish = async (secret = false) => { await tx`update wa_events set status = 'done', error = null, payload = ${secret ? null : tx.json(e.payload)} where id = ${e.id}`; return "done" as const; };

    const change = readIdentityChange(e.payload);
    if (change) {
      if (change.phone) await tx`update wa_contacts set phone = null where phone = ${change.phone} and id <> ${contactId}`;
      await tx`update wa_contacts set wa_user_id = coalesce(${change.waUserId ?? null}, wa_user_id), phone = coalesce(${change.phone ?? null}, phone) where id = ${contactId}`;
      return finish();
    }
    const input = readInput(e.payload);
    const [contact] = await tx`select * from wa_contacts where id = ${contactId}`;
    if (!input || contact.blockedAt || contact.eraseRequestedAt) return finish();

    const photo = e.payload.type === "image", limit = photo ? PHOTO_LIMIT : FLOOD_LIMIT;
    const [flood] = await tx`select count(*)::int as n from wa_events where contact_id = ${contactId} and id <= ${e.id} and received_at > ${new Date(e.receivedAt.getTime() - MIN)}
      and (payload->>'type' is not distinct from 'image') = ${photo}`;
    if (flood.n > limit) {
      if (flood.n === limit + 1) await queueReply(tx, contactId, { type: "text", text: T[contact.language as Lang].slowDown });
      return finish(isSecret(flows, await loadSession(tx, contactId)));
    }

    const c: StepCtx = { sql: tx, contactId, lang: contact.language, t: T[contact.language as Lang], answers: {}, webBaseUrl: d.webBaseUrl, now: now(), svc,
      contact: { phone: contact.phone, profileName: contact.profileName, userId: contact.userId },
      more: (await tx`select 1 from wa_events where contact_id = ${contactId} and status = 'new' and id > ${e.id} limit 1`).length > 0 };
    setLang(c, contact.language);
    const session = await loadSession(tx, contactId);
    const [row] = await tx`insert into wa_messages (contact_id, direction, wa_message_id, body, status, created_at)
      values (${contactId}, 'in', ${e.key}, '[hidden]', 'received', ${now()}) returning id`;
    const r = await respond(c, contact, session, input);
    if (!r.secret) await tx`update wa_messages set body = ${describe(input).slice(0, 4096)} where id = ${row.id}`;

    // CNV-002: "Sorry" once for a burst (a photo album), not once per message
    if (!(r.repeated && c.more)) for (const reply of r.replies) await queueReply(tx, contactId, reply);
    if (r.session) await tx`insert into wa_conversations (contact_id, flow, step, answers)
      values (${contactId}, ${r.session.flow}, ${r.session.step}, ${tx.json(r.session.answers as any)})
      on conflict (contact_id) do update set flow = excluded.flow, step = excluded.step, answers = excluded.answers`;
    else await tx`delete from wa_conversations where contact_id = ${contactId}`;
    return finish(r.secret);
  });

  /** WAC-007: a message that breaks us is tried 5 times, then given up with an apology. Returns when to look again. */
  async function answerFailed(contactId: number, eventId: number, err: unknown) {
    log.error({ err, eventId }, "chat message failed");
    await inTx(async (tx) => {
      const [e] = await tx`update wa_events set attempts = attempts + 1, error = ${String((err as Error)?.message ?? err).slice(0, 300)} where id = ${eventId} returning attempts`;
      const wait = EVENT_WAITS[e.attempts - 1];
      if (wait) { await tx`update wa_events set next_try_at = ${new Date(now().getTime() + wait)} where id = ${eventId}`; return; }
      const [c] = await tx`select language from wa_contacts where id = ${contactId}`;
      const secret = isSecret(flows, await loadSession(tx, contactId));
      await tx`update wa_events set status = 'failed' ${secret ? tx`, payload = null` : tx``} where id = ${eventId}`;
      await queueReply(tx, contactId, { type: "text", text: T[c.language as Lang].broke });
    });
  }

  // ---------------------------------------------------------------- sending
  /** Sends the oldest queued message. */
  const sendNext = (contactId: number) => inTx(async (tx): Promise<"done" | "none" | Date> => {
    await lock(tx, contactId);
    const [m] = await tx`select m.id, m.content, m.category, m.attempts, m.next_try_at, c.phone, c.wa_user_id, c.blocked_at
      from wa_messages m join wa_contacts c on c.id = m.contact_id where m.contact_id = ${contactId} and m.status = 'queued' order by m.id limit 1`;
    if (!m) return "none";
    if (m.nextTryAt > now()) return m.nextTryAt as Date;
    try {
      const id = await d.client.send(m, m.content);
      await tx`update wa_messages set status = 'sent', wa_message_id = ${id}, sent_at = ${now()}, error = null, cost = ${await costOf(tx, m.category, now())} where id = ${m.id}`;
    } catch (err) {
      if (!(err instanceof SendError)) throw err;
      const wait = err.retry ? SEND_WAITS[m.attempts] : undefined;
      log.warn({ messageId: m.id, error: err.message, retry: !!wait }, "WhatsApp message not sent");
      await tx`update wa_messages set attempts = attempts + 1, error = ${err.message},
        ${wait ? tx`next_try_at = ${new Date(now().getTime() + wait)}` : tx`status = 'failed'`} where id = ${m.id}`;
    }
    return "done";
  });

  /** CNV-007: after the goodbye is out. Event keys stay (empty) so a resent message is not taken as new. */
  async function erase(contactId: number) {
    const [c] = await sql`select c.user_id, u.password_hash is null as chat_only from wa_contacts c left join users u on u.id = c.user_id
      where c.id = ${contactId} and c.erase_requested_at is not null`;
    if (!c) return;
    if (c.userId && c.chatOnly) await deleteUser(d.app, c.userId);         // CAC-006
    await inTx(async (tx) => {
      await lock(tx, contactId);
      await tx`update wa_events set payload = null, contact_id = null, status = 'done' where contact_id = ${contactId}`;
      await tx`delete from wa_contacts where id = ${contactId}`;
    });
  }

  async function handleContact(contactId: number) {
    let again: Date | undefined;
    for (;;) {
      const seen: { eventId?: number } = {};
      const r = await answerNext(contactId, seen).catch(async (err) => {
        if (!seen.eventId) throw err;
        await answerFailed(contactId, seen.eventId, err);
        return "done" as const;
      });
      if (r === "none") break;
      if (r !== "done") { again = r; break; }
    }
    for (;;) {
      const r = await sendNext(contactId);
      if (r === "none") { await erase(contactId); break; }
      if (r !== "done") { again = !again || r < again ? r : again; break; }
    }
    if (again) await d.wake.contact(contactId, Math.max(500, again.getTime() - now().getTime()));
  }

  // ---------------------------------------------------------------- delivery status (WAC-009)
  async function handleStatus(eventId: number) {
    const [e] = await sql`select id, payload, attempts from wa_events where id = ${eventId} and status = 'new'`;
    if (!e) return;
    // Emptied when done: it holds the person's number and is not needed again (CNV-007)
    const s = e.payload, done = () => sql`update wa_events set status = 'done', payload = null where id = ${eventId}`;
    if (s.status !== "failed" && !(s.status in RANK)) return void (await done());
    const [m] = await sql`select id from wa_messages where wa_message_id = ${s.id}`;
    if (!m) {
      // Meta can be faster than our own "sent" note; the every-minute sweep looks again, then gives up
      if (e.attempts >= 2) await done();
      else await sql`update wa_events set attempts = attempts + 1 where id = ${eventId}`;
      return;
    }
    if (s.status === "failed") {
      const x = s.errors?.[0], error = `${x?.code ?? "?"}: ${String(x?.error_data?.details ?? x?.title ?? x?.message ?? "failed").slice(0, 300)}`;
      await sql`update wa_messages set status = 'failed', cost = 0, error = ${error} where id = ${m.id} and status in ('queued', 'sent')`;
    } else {
      const to = s.status === "played" ? "read" : s.status, lower = Object.keys(RANK).filter((k) => RANK[k] < RANK[to]);
      await sql`update wa_messages set status = ${to} where id = ${m.id} and status = any(${lower}::text[])`;
    }
    await done();
  }

  // ---------------------------------------------------------------- schedules
  async function minute() {
    const due = await sql`select id, contact_id from wa_notifications where status = 'waiting' and send_after <= ${now()} order by send_after, id limit 500`;
    for (const n of due) {
      try {
        if (await inTx(async (tx) => { await lock(tx, n.contactId); return decide(tx, n.id, now(), d.dailyPeople); })) await d.wake.contact(n.contactId);
      } catch (err) { log.error({ err, notificationId: n.id }, "notification failed"); }
    }
    // Anything whose wake-up was lost, for example in a restart (WAC-003)
    const t = now();
    const waiting = await sql`select contact_id as id from wa_events where status = 'new' and kind = 'message' and next_try_at <= ${t}
      union select contact_id from wa_messages where status = 'queued' and next_try_at <= ${t}
      union select id from wa_contacts where erase_requested_at is not null`;
    for (const c of waiting) await d.wake.contact(c.id);
    for (const e of await sql`select id from wa_events where status = 'new' and kind = 'status' limit 1000`) await d.wake.status(e.id);
  }

  async function nightly() {
    await sql`delete from wa_events where received_at < ${new Date(now().getTime() - RAW_EVENT_DAYS * DAY)}`;
    const old = sql`select id from wa_contacts where coalesce(last_inbound_at, created_at) < ${now()}::timestamptz - make_interval(months => ${CHAT_MONTHS})`;
    await sql`delete from wa_notifications where contact_id in (${old})`;
    await sql`delete from wa_conversations where contact_id in (${old})`;
    await sql`delete from wa_messages where contact_id in (${old})`;
  }

  return { receive, handleContact, handleStatus, minute, nightly, notify: (n) => planNotification(sql, n),
    async notifyUser(userId, n) {
      const [c] = await sql`select id from wa_contacts where user_id = ${userId}`;
      if (c) await planNotification(sql, { ...n, contactId: c.id });
    } };
}
